import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Info, Plus, ShieldCheck, Undo2 } from "lucide-react";
import { inventoryApi } from "@/api/inventory.api";
import { ordersApi } from "@/api/orders.api";
import { productsApi } from "@/api/products.api";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { useReservationHistoryStore } from "@/store/reservationHistory.store";
import { PageHeader } from "@/components/common/PageHeader";
import { ReservationStatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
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
import { formatDateTime, formatNumber, shortId } from "@/utils/format";

const releaseByIdSchema = z.object({
  reservation_id: z.string().trim().uuid("Enter a valid reservation UUID"),
});

type ReleaseByIdValues = z.infer<typeof releaseByIdSchema>;

export function ReservationsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canReserve = hasPermission("inventory.reserve");

  const sessionReservations = useReservationHistoryStore((s) => s.items);
  const upsertReservation = useReservationHistoryStore((s) => s.upsertReservation);

  const [createOpen, setCreateOpen] = useState(false);
  const [releaseConfirmId, setReleaseConfirmId] = useState<string | null>(null);

  const orgReservations = sessionReservations.filter(
    (r) => r.organization_id === user?.organization_id,
  );

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.list({ status: "CONFIRMED", limit: 100 }),
    queryFn: () => ordersApi.list({ status: "CONFIRMED", limit: 100 }),
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: () => productsApi.list({ limit: 100 }),
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.warehouses.list({ limit: 100 }),
    queryFn: () => warehousesApi.list({ limit: 100 }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReleaseByIdValues>({
    resolver: zodResolver(releaseByIdSchema),
    mode: "onTouched",
  });

  const releaseMutation = useMutation({
    mutationFn: (reservationId: string) => inventoryApi.releaseReservation(reservationId),
    onSuccess: (released) => {
      upsertReservation(released);
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        "Reservation released",
        `Reservation ${released.id.slice(0, 8)}… is now ${released.status}`,
      );
      setReleaseConfirmId(null);
      reset();
    },
    onError: (err) => {
      toast.error("Failed to release reservation", parseApiError(err).message);
      setReleaseConfirmId(null);
    },
  });

  const products = productsQuery.data?.items ?? [];
  const warehouses = warehousesQuery.data?.items ?? [];
  const orders = ordersQuery.data?.items ?? [];
  const productMap = new Map(products.map((p) => [p.id, p]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Reservations"
        description="Reserve available warehouse stock for confirmed orders and release unused reservations."
        actions={
          canReserve && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create reservation
            </Button>
          )
        }
      />

      {/* Honest API capability notice */}
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
        <div className="leading-relaxed">
          <p className="font-semibold">Backend Reservation Endpoints Scope</p>
          <p className="mt-0.5 text-indigo-900">
            The StockPilot backend currently exposes{" "}
            <code className="font-mono">POST /api/v1/inventory/reservations</code> and{" "}
            <code className="font-mono">POST /api/v1/inventory/reservations/&#123;id&#125;/release</code>,
            but does not expose a <code className="font-mono">GET</code> listing endpoint.
            Reservations you create or release in this browser session are tracked below, and you
            can release any known reservation UUID directly.
          </p>
        </div>
      </div>

      {/* Release by Reservation UUID */}
      {canReserve && (
        <Card>
          <CardHeader>
            <CardTitle>Release Reservation by ID</CardTitle>
            <CardDescription>
              Manually release an ACTIVE reservation UUID to return reserved stock to available inventory.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit((values) => setReleaseConfirmId(values.reservation_id))}
              noValidate
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <FormField
                id="release-reservation-uuid"
                label="Reservation UUID"
                required
                error={errors.reservation_id?.message}
                className="flex-1 max-w-md"
              >
                <Input
                  id="release-reservation-uuid"
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  error={Boolean(errors.reservation_id)}
                  {...register("reservation_id")}
                />
              </FormField>
              <Button type="submit" variant="outline">
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                Release reservation
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Session Reservations Table */}
      {orgReservations.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No reservations created in this session"
          description="Create a reservation for a confirmed order to allocate stock from a specific warehouse."
          action={
            canReserve && orders.length > 0 ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create reservation
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Session Reservations ({orgReservations.length})</CardTitle>
          </CardHeader>
          <TableContainer label="Session reservations" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reservation ID</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">Quantity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Expires At</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orgReservations.map((res) => {
                  const product = productMap.get(res.product_id);
                  const wh = warehouseMap.get(res.warehouse_id);
                  return (
                    <TableRow key={res.id}>
                      <TableCell>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                          {shortId(res.id)}
                        </code>
                      </TableCell>
                      <TableCell>
                        <Link
                          to={`/orders/${res.order_id}`}
                          className="font-mono text-xs font-medium text-indigo-600 hover:underline"
                        >
                          {shortId(res.order_id)}
                        </Link>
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
                        {res.status === "ACTIVE" && canReserve ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setReleaseConfirmId(res.id)}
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
        </Card>
      )}

      <CreateReservationModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        orders={orders}
        products={products}
        warehouses={warehouses}
      />

      <ConfirmDialog
        open={Boolean(releaseConfirmId)}
        onClose={() => setReleaseConfirmId(null)}
        onConfirm={() => {
          if (releaseConfirmId) releaseMutation.mutate(releaseConfirmId);
        }}
        isLoading={releaseMutation.isPending}
        variant="destructive"
        title="Release stock reservation?"
        description="This releases the reservation and immediately restores the reserved units to available inventory."
        confirmLabel="Release reservation"
        details={
          releaseConfirmId && (
            <code className="font-mono text-xs text-slate-700 break-all">{releaseConfirmId}</code>
          )
        }
      />
    </div>
  );
}

