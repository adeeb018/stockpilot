import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Boxes, Pencil } from "lucide-react";
import { inventoryApi } from "@/api/inventory.api";
import { productsApi } from "@/api/products.api";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { ActiveStatusBadge, MovementTypeBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CardGridSkeleton, TableSkeleton } from "@/components/common/LoadingSkeleton";
import { StatCard } from "@/components/common/StatCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WarehouseFormModal } from "@/features/warehouses/WarehouseFormModal";
import { computeAvailableQuantity, formatDateTime, formatNumber } from "@/utils/format";

export function WarehouseDetailPage() {
  const { warehouseId = "" } = useParams<{ warehouseId: string }>();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canUpdate = hasPermission("warehouse.update");

  const [editOpen, setEditOpen] = useState(false);

  const warehouseQuery = useQuery({
    queryKey: queryKeys.warehouses.detail(warehouseId),
    queryFn: () => warehousesApi.get(warehouseId),
    enabled: Boolean(warehouseId),
  });

  const balancesQuery = useQuery({
    queryKey: queryKeys.inventory.balances({ warehouse_id: warehouseId }),
    queryFn: () => inventoryApi.getBalances({ warehouse_id: warehouseId, limit: 100 }),
    enabled: Boolean(warehouseId),
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: () => productsApi.list({ limit: 100 }),
  });

  const movementsQuery = useQuery({
    queryKey: queryKeys.inventory.movements({ warehouse_id: warehouseId, limit: 20 }),
    queryFn: () => inventoryApi.getMovements({ warehouse_id: warehouseId, limit: 20 }),
    enabled: Boolean(warehouseId),
  });

  if (warehouseQuery.isLoading) {
    return (
      <div className="space-y-6">
        <CardGridSkeleton count={4} />
        <TableSkeleton rows={4} columns={4} />
      </div>
    );
  }

  if (warehouseQuery.isError || !warehouseQuery.data) {
    return (
      <div className="space-y-4">
        <Link
          to="/warehouses"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Warehouses
        </Link>
        <ErrorState error={warehouseQuery.error} title="Warehouse unavailable" />
      </div>
    );
  }

  const warehouse = warehouseQuery.data;
  const balances = balancesQuery.data ?? [];
  const productById = new Map(
    (productsQuery.data?.items ?? []).map((p) => [p.id, p]),
  );

  const totalOnHand = balances.reduce((sum, b) => sum + b.quantity_on_hand, 0);
  const totalReserved = balances.reduce((sum, b) => sum + b.quantity_reserved, 0);
  const totalAvailable = computeAvailableQuantity(totalOnHand, totalReserved);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to="/warehouses"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Warehouses
        </Link>
        <PageHeader
          title={warehouse.name}
          description={`Code: ${warehouse.code}${warehouse.address ? ` • ${warehouse.address}` : ""}`}
          actions={
            <div className="flex items-center gap-2">
              <ActiveStatusBadge isActive={warehouse.is_active} />
              {canUpdate && (
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit warehouse
                </Button>
              )}
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Tracked SKUs"
          value={formatNumber(balances.length)}
          sublabel="Balances in this facility"
          icon={Boxes}
        />
        <StatCard
          label="Total On Hand"
          value={formatNumber(totalOnHand)}
          sublabel="Physical units stored"
        />
        <StatCard
          label="Total Reserved"
          value={formatNumber(totalReserved)}
          sublabel="Held for confirmed orders"
          tone="amber"
        />
        <StatCard
          label="Total Available"
          value={formatNumber(totalAvailable)}
          sublabel="Ready to reserve or transfer"
          tone="emerald"
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Inventory Summary</CardTitle>
        </CardHeader>
        {balancesQuery.isLoading ? (
          <div className="p-5">
            <TableSkeleton rows={4} columns={4} />
          </div>
        ) : balances.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No inventory balances in this warehouse"
              description="Use Stock Adjustment or Inventory Transfer on the Inventory page to allocate stock here."
            />
          </CardContent>
        ) : (
          <TableContainer label="Warehouse inventory balances" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead className="text-right">On Hand</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {balances.map((b) => {
                  const product = productById.get(b.product_id);
                  const available = computeAvailableQuantity(
                    b.quantity_on_hand,
                    b.quantity_reserved,
                  );
                  return (
                    <TableRow key={b.id}>
                      <TableCell>
                        <Link
                          to={`/products/${b.product_id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {product?.name ?? b.product_id}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                          {product?.sku ?? "—"}
                        </code>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(b.quantity_on_hand)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-amber-700">
                        {formatNumber(b.quantity_reserved)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                        {formatNumber(available)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Recent Warehouse Movements</CardTitle>
        </CardHeader>
        {movementsQuery.isLoading ? (
          <div className="p-5">
            <TableSkeleton rows={3} columns={4} />
          </div>
        ) : !movementsQuery.data || movementsQuery.data.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No movements yet"
              description="Inventory ledger entries for this warehouse will appear here."
            />
          </CardContent>
        ) : (
          <TableContainer label="Warehouse movement history" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Delta</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movementsQuery.data.map((m) => {
                  const product = productById.get(m.product_id);
                  return (
                    <TableRow key={m.id}>
                      <TableCell>
                        <MovementTypeBadge type={m.movement_type} />
                      </TableCell>
                      <TableCell className="text-xs font-medium text-slate-800">
                        {product ? `${product.name} (${product.sku})` : m.product_id}
                      </TableCell>
                      <TableCell
                        className={`text-right font-semibold tabular-nums ${
                          m.quantity_delta > 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {m.reference_type ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {formatDateTime(m.created_at)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <WarehouseFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        warehouse={warehouse}
      />
    </div>
  );
}

