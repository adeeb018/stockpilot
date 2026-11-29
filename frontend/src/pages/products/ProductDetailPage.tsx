import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Boxes, Pencil, Warehouse as WarehouseIcon } from "lucide-react";
import { analyticsApi } from "@/api/analytics.api";
import { inventoryApi } from "@/api/inventory.api";
import { productsApi } from "@/api/products.api";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { ActiveStatusBadge, MovementTypeBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState, PermissionNotice } from "@/components/common/ErrorState";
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
import { ProductFormModal } from "@/features/products/ProductFormModal";
import { computeAvailableQuantity, formatCurrency, formatDateTime, formatNumber } from "@/utils/format";

export function ProductDetailPage() {
  const { productId = "" } = useParams<{ productId: string }>();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canUpdate = hasPermission("product.update");
  const hasAnalytics = hasPermission("analytics.read");

  const [editOpen, setEditOpen] = useState(false);

  const productQuery = useQuery({
    queryKey: queryKeys.products.detail(productId),
    queryFn: () => productsApi.get(productId),
    enabled: Boolean(productId),
  });

  const balancesQuery = useQuery({
    queryKey: queryKeys.inventory.balances({ product_id: productId }),
    queryFn: () => inventoryApi.getBalances({ product_id: productId, limit: 100 }),
    enabled: Boolean(productId),
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.warehouses.list({ limit: 100 }),
    queryFn: () => warehousesApi.list({ limit: 100 }),
  });

  const movementsQuery = useQuery({
    queryKey: queryKeys.inventory.movements({ product_id: productId, limit: 20 }),
    queryFn: () => inventoryApi.getMovements({ product_id: productId, limit: 20 }),
    enabled: Boolean(productId),
  });

  const productStockAnalyticsQuery = useQuery({
    queryKey: queryKeys.analytics.productStock(productId),
    queryFn: () => analyticsApi.getProductStock(productId),
    enabled: Boolean(productId) && hasAnalytics && Boolean(productQuery.data?.is_active),
    retry: false,
  });

  if (productQuery.isLoading) {
    return (
      <div className="space-y-6">
        <CardGridSkeleton count={3} />
        <TableSkeleton rows={4} columns={5} />
      </div>
    );
  }

  if (productQuery.isError || !productQuery.data) {
    return (
      <div className="space-y-4">
        <Link
          to="/products"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Products
        </Link>
        <ErrorState error={productQuery.error} title="Product unavailable" />
      </div>
    );
  }

  const product = productQuery.data;
  const warehouseById = new Map(
    (warehousesQuery.data?.items ?? []).map((w) => [w.id, w]),
  );

  const balances = balancesQuery.data ?? [];
  const totalOnHand =
    productStockAnalyticsQuery.data?.total_quantity_on_hand ??
    balances.reduce((acc, b) => acc + b.quantity_on_hand, 0);
  const totalReserved =
    productStockAnalyticsQuery.data?.total_quantity_reserved ??
    balances.reduce((acc, b) => acc + b.quantity_reserved, 0);
  const totalAvailable =
    productStockAnalyticsQuery.data?.total_available_quantity ??
    computeAvailableQuantity(totalOnHand, totalReserved);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          to="/products"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Products
        </Link>
        <PageHeader
          title={product.name}
          description={`SKU: ${product.sku}`}
          actions={
            <div className="flex items-center gap-2">
              <ActiveStatusBadge isActive={product.is_active} />
              {canUpdate && (
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit product
                </Button>
              )}
            </div>
          }
        />
      </div>

      {/* Product Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Unit Price"
          value={formatCurrency(product.unit_price)}
          sublabel={product.category_id ? `Category ${product.category_id.slice(0, 8)}…` : "Uncategorized"}
        />
        <StatCard
          label="Total On Hand"
          value={formatNumber(totalOnHand)}
          sublabel="Physical units across warehouses"
          icon={Boxes}
        />
        <StatCard
          label="Reserved"
          value={formatNumber(totalReserved)}
          sublabel="Allocated to active reservations"
          tone="amber"
        />
        <StatCard
          label="Available"
          value={formatNumber(totalAvailable)}
          sublabel="On hand minus reserved"
          tone="emerald"
        />
      </div>

      {!hasAnalytics && (
        <PermissionNotice
          permission="analytics.read"
          feature="Dedicated product analytics breakdown"
        />
      )}

      {/* Description Card */}
      <Card>
        <CardHeader>
          <CardTitle>Catalog Metadata</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Product UUID</p>
            <code className="mt-0.5 block font-mono text-xs text-slate-800 break-all">
              {product.id}
            </code>
          </div>
          <div>
            <p className="text-xs text-slate-500">Category UUID</p>
            <code className="mt-0.5 block font-mono text-xs text-slate-800 break-all">
              {product.category_id ?? "None"}
            </code>
          </div>
          <div>
            <p className="text-xs text-slate-500">Description</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
              {product.description || "No description provided."}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Stock across warehouses */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <WarehouseIcon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Stock by Warehouse
          </CardTitle>
        </CardHeader>
        {balancesQuery.isLoading ? (
          <div className="p-5">
            <TableSkeleton rows={3} columns={4} />
          </div>
        ) : balances.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No warehouse balances yet"
              description="Adjust stock on the Inventory page to initialize a balance for this product."
            />
          </CardContent>
        ) : (
          <TableContainer label="Warehouse stock breakdown" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">On Hand</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {balances.map((b) => {
                  const wh = warehouseById.get(b.warehouse_id);
                  const available = computeAvailableQuantity(
                    b.quantity_on_hand,
                    b.quantity_reserved,
                  );
                  return (
                    <TableRow key={b.id}>
                      <TableCell>
                        <Link
                          to={`/warehouses/${b.warehouse_id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {wh ? `${wh.name} (${wh.code})` : b.warehouse_id}
                        </Link>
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

      {/* Recent Movements */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Recent Stock Movements</CardTitle>
        </CardHeader>
        {movementsQuery.isLoading ? (
          <div className="p-5">
            <TableSkeleton rows={3} columns={4} />
          </div>
        ) : !movementsQuery.data || movementsQuery.data.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No movements recorded"
              description="Adjustments, transfers, and order fulfillments for this product will appear here."
            />
          </CardContent>
        ) : (
          <TableContainer label="Product movement history" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">Delta</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movementsQuery.data.map((m) => {
                  const wh = warehouseById.get(m.warehouse_id);
                  return (
                    <TableRow key={m.id}>
                      <TableCell>
                        <MovementTypeBadge type={m.movement_type} />
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        {wh ? `${wh.name} (${wh.code})` : m.warehouse_id}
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

      <ProductFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        product={product}
      />
    </div>
  );
}

