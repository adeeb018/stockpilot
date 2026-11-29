import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  PackageCheck,
  ShieldPlus,
  Undo2,
  XCircle,
} from "lucide-react";
import { inventoryApi } from "@/api/inventory.api";
import { ordersApi } from "@/api/orders.api";
import { productsApi } from "@/api/products.api";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { useReservationHistoryStore } from "@/store/reservationHistory.store";
import { PageHeader } from "@/components/common/PageHeader";
import { OrderStatusBadge, ReservationStatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CardGridSkeleton, TableSkeleton } from "@/components/common/LoadingSkeleton";
import { StatCard } from "@/components/common/StatCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { CreateReservationModal } from "@/features/reservations/CreateReservationModal";
import { parseApiError } from "@/utils/errors";
import { formatCurrency, formatDateTime, formatNumber, shortId } from "@/utils/format";

type OrderAction = "confirm" | "cancel" | "fulfill" | null;

export function OrderDetailPage() {
  const { orderId = "" } = useParams<{ orderId: string }>();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const user = useAuthStore((s) => s.user);
  const sessionReservations = useReservationHistoryStore((s) => s.items);
  const upsertReservation = useReservationHistoryStore((s) => s.upsertReservation);

  const [pendingAction, setPendingAction] = useState<OrderAction>(null);
  const [reserveModalOpen, setReserveModalOpen] = useState(false);
  const [reserveProductId, setReserveProductId] = useState("");
  const [releasingId, setReleasingId] = useState<string | null>(null);

  const orderQuery = useQuery({
    queryKey: queryKeys.orders.detail(orderId),
    queryFn: () => ordersApi.get(orderId),
    enabled: Boolean(orderId),
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: () => productsApi.list({ limit: 100 }),
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.warehouses.list({ limit: 100 }),
    queryFn: () => warehousesApi.list({ limit: 100 }),
  });

  const orderReservations = sessionReservations.filter(
    (r) => r.order_id === orderId && r.organization_id === user?.organization_id,
  );

  const actionMutation = useMutation({
    mutationFn: async (action: Exclude<OrderAction, null>) => {
      if (action === "confirm") return ordersApi.confirm(orderId);
      if (action === "cancel") return ordersApi.cancel(orderId);
      return ordersApi.fulfill(orderId);
    },
    onSuccess: (updated, action) => {
      // Sync local session reservation badges when order transitions to CANCELLED or FULFILLED
      if (action === "cancel" || action === "fulfill") {
        const nextStatus = action === "cancel" ? "RELEASED" : "FULFILLED";
        for (const res of orderReservations) {
          if (res.status === "ACTIVE") {
            upsertReservation({ ...res, status: nextStatus });
          }
        }
      }

      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });

      toast.success(
        `Order ${updated.status.toLowerCase()}`,
        `${updated.order_number} is now ${updated.status}`,
      );
      setPendingAction(null);
    },
    onError: (err) => {
      toast.error("Order action failed", parseApiError(err).message);
      setPendingAction(null);
    },
  });

  const releaseMutation = useMutation({
    mutationFn: (reservationId: string) => inventoryApi.releaseReservation(reservationId),
    onSuccess: (released) => {
      upsertReservation(released);
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success("Reservation released", "Reserved stock returned to available balance.");
      setReleasingId(null);
    },
    onError: (err) => {
      toast.error("Release failed", parseApiError(err).message);
      setReleasingId(null);
    },
  });

  if (orderQuery.isLoading) {
    return (
      <div className="space-y-6">
        <CardGridSkeleton count={3} />
        <TableSkeleton rows={4} columns={4} />
      </div>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="space-y-4">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Orders
        </Link>
        <ErrorState error={orderQuery.error} title="Order unavailable" />
      </div>
    );
  }

  const order = orderQuery.data;
  const products = productsQuery.data?.items ?? [];
  const warehouses = warehousesQuery.data?.items ?? [];
  const productMap = new Map(products.map((p) => [p.id, p]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  const canConfirm = order.status === "DRAFT" && hasPermission("order.confirm");
  const canCancel =
    (order.status === "DRAFT" || order.status === "CONFIRMED") &&
    hasPermission("order.cancel");
  const canFulfill = order.status === "CONFIRMED" && hasPermission("order.fulfill");
  const canReserve = order.status === "CONFIRMED" && hasPermission("inventory.reserve");

  const totalUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Orders
        </Link>
        <PageHeader
          title={order.order_number}
          description={`Order ID: ${order.id}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              {canConfirm && (
                <Button size="sm" onClick={() => setPendingAction("confirm")}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirm order
                </Button>
              )}
              {canReserve && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setReserveProductId(order.items[0]?.product_id ?? "");
                    setReserveModalOpen(true);
                  }}
                >
                  <ShieldPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Reserve stock
                </Button>
              )}
              {canFulfill && (
                <Button size="sm" onClick={() => setPendingAction("fulfill")}>
                  <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Fulfill order
                </Button>
              )}
              {canCancel && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setPendingAction("cancel")}
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel order
                </Button>
              )}
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Order Status" value={order.status} sublabel="Current workflow state" />
        <StatCard
          label="Total Amount"
          value={formatCurrency(order.total_amount)}
          sublabel={`${order.items.length} line item(s)`}
          tone="indigo"
        />
        <StatCard
          label="Total Ordered Units"
          value={formatNumber(totalUnits)}
          sublabel="Must be 100% reserved before fulfillment"
        />
      </div>

      {/* Order Items */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Order Line Items</CardTitle>
          <CardDescription>
            Unit prices are snapshotted from the product catalog when the order is created.
          </CardDescription>
        </CardHeader>
        <TableContainer label="Order items" className="border-0 rounded-none shadow-none">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Line Total</TableHead>
                {canReserve && <TableHead className="text-right">Reserve</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.items.map((item) => {
                const product = productMap.get(item.product_id);
                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Link
                        to={`/products/${item.product_id}`}
                        className="font-medium text-slate-900 hover:text-indigo-600"
                      >
                        {product?.name ?? item.product_id}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                        {product?.sku ?? "—"}
                      </code>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(item.quantity)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(item.unit_price)}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-slate-900">
                      {formatCurrency(item.line_total)}
                    </TableCell>
                    {canReserve && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setReserveProductId(item.product_id);
                            setReserveModalOpen(true);
                          }}
                        >
                          Reserve
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Session-tracked Reservations for this Order */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Reservations for this Order (Current Session)</CardTitle>
          <CardDescription>
            Reservations created or released in this session appear here. Note: the backend does
            not expose a <code className="font-mono">GET /inventory/reservations</code> query
            endpoint, so reservations created externally are not listed automatically.
          </CardDescription>
        </CardHeader>
        {orderReservations.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No session reservations recorded for this order"
              description={
                order.status === "CONFIRMED"
                  ? "Reserve stock for each item before fulfilling this order."
                  : "Confirm the draft order first to allow stock reservations."
              }
              action={
                canReserve ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setReserveProductId(order.items[0]?.product_id ?? "");
                      setReserveModalOpen(true);
                    }}
                  >
                    <ShieldPlus className="h-4 w-4" aria-hidden="true" />
                    Reserve stock
                  </Button>
                ) : undefined
              }
            />
          </CardContent>
        ) : (
          <TableContainer label="Order reservations" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reservation ID</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Expires At</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orderReservations.map((res) => {
                  const product = productMap.get(res.product_id);
                  const wh = warehouseMap.get(res.warehouse_id);
                  return (
                    <TableRow key={res.id}>
                      <TableCell className="font-mono text-xs text-slate-600">
                        {shortId(res.id)}
                      </TableCell>
                      <TableCell className="text-xs font-medium text-slate-900">
                        {product ? `${product.name} (${product.sku})` : shortId(res.product_id)}
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {wh ? `${wh.name} (${wh.code})` : shortId(res.warehouse_id)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatNumber(res.quantity)}
                      </TableCell>
                      <TableCell>
                        <ReservationStatusBadge status={res.status} />
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {formatDateTime(res.expires_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        {res.status === "ACTIVE" && hasPermission("inventory.reserve") ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setReleasingId(res.id)}
                          >
                            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Release
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Modals & Confirmations */}
      <CreateReservationModal
        open={reserveModalOpen}
        onClose={() => setReserveModalOpen(false)}
        orders={[
          {
            id: order.id,
            order_number: order.order_number,
            status: order.status,
            total_amount: order.total_amount,
            created_at: "",
          },
        ]}
        products={products}
        warehouses={warehouses}
        defaultOrderId={order.id}
        defaultProductId={reserveProductId}
      />

      <ConfirmDialog
        open={pendingAction === "confirm"}
        onClose={() => setPendingAction(null)}
        onConfirm={() => actionMutation.mutate("confirm")}
        isLoading={actionMutation.isPending}
        title="Confirm order?"
        description="Confirming verifies that all products are active and transitions the order from DRAFT to CONFIRMED so stock can be reserved."
        confirmLabel="Confirm order"
      />

      <ConfirmDialog
        open={pendingAction === "fulfill"}
        onClose={() => setPendingAction(null)}
        onConfirm={() => actionMutation.mutate("fulfill")}
        isLoading={actionMutation.isPending}
        title="Fulfill order?"
        description="Fulfillment requires active, unexpired stock reservations that exactly cover every line item. Physical on-hand and reserved balances will be decremented atomically."
        confirmLabel="Fulfill order"
      />

      <ConfirmDialog
        open={pendingAction === "cancel"}
        onClose={() => setPendingAction(null)}
        onConfirm={() => actionMutation.mutate("cancel")}
        isLoading={actionMutation.isPending}
        variant="destructive"
        title="Cancel order?"
        description="Cancelling this order will automatically release any active stock reservations tied to it and mark the order as CANCELLED."
        confirmLabel="Cancel order"
      />

      <ConfirmDialog
        open={Boolean(releasingId)}
        onClose={() => setReleasingId(null)}
        onConfirm={() => {
          if (releasingId) releaseMutation.mutate(releasingId);
        }}
        isLoading={releaseMutation.isPending}
        variant="destructive"
        title="Release reservation?"
        description="Releasing returns the reserved quantity back to available warehouse inventory."
        confirmLabel="Release reservation"
      />
    </div>
  );
}

