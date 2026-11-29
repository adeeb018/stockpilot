import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BarChart3, DollarSign, Package, Warehouse } from "lucide-react";
import { analyticsApi } from "@/api/analytics.api";
import { productsApi } from "@/api/products.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState, PermissionNotice } from "@/components/common/ErrorState";
import { CardGridSkeleton, TableSkeleton } from "@/components/common/LoadingSkeleton";
import { StatCard } from "@/components/common/StatCard";
import { WarehouseComparisonChart } from "@/components/charts/WarehouseComparisonChart";
import { MovementSummaryChart } from "@/components/charts/MovementSummaryChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatNumber } from "@/utils/format";

export function AnalyticsPage() {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnalytics = hasPermission("analytics.read");

  const [threshold, setThreshold] = useState(10);
  const [selectedProductId, setSelectedProductId] = useState("");

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({ is_active: true, limit: 100 }),
    queryFn: () => productsApi.list({ is_active: true, limit: 100 }),
  });

  const activeProducts = productsQuery.data?.items ?? [];
  const effectiveProductId = selectedProductId || activeProducts[0]?.id || "";

  const valuationQuery = useQuery({
    queryKey: queryKeys.analytics.valuation,
    queryFn: analyticsApi.getValuation,
    enabled: hasAnalytics,
    retry: false,
  });

  const lowStockQuery = useQuery({
    queryKey: queryKeys.analytics.lowStock({ threshold }),
    queryFn: () => analyticsApi.getLowStock({ threshold, limit: 50 }),
    enabled: hasAnalytics,
    retry: false,
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.analytics.warehouses,
    queryFn: analyticsApi.getWarehouseSummaries,
    enabled: hasAnalytics,
    retry: false,
  });

  const movementsQuery = useQuery({
    queryKey: queryKeys.analytics.movements,
    queryFn: analyticsApi.getMovementSummary,
    enabled: hasAnalytics,
    retry: false,
  });

  const productStockQuery = useQuery({
    queryKey: queryKeys.analytics.productStock(effectiveProductId),
    queryFn: () => analyticsApi.getProductStock(effectiveProductId),
    enabled: hasAnalytics && Boolean(effectiveProductId),
    retry: false,
  });

  if (!hasAnalytics) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Analytics"
          description="Inventory valuation, warehouse comparison, low-stock alerts, and movement summaries."
        />
        <PermissionNotice
          permission="analytics.read"
          feature="Inventory Analytics"
        />
        <EmptyState
          icon={BarChart3}
          title="Analytics endpoints unavailable for current role"
          description="All /api/v1/inventory/analytics/* routes require the analytics.read permission. Once granted to your role in the database, reload or sign in again to view these reports."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Real-time inventory valuation, low-stock diagnostics, warehouse comparison, and movement analytics."
      />

      {/* Valuation Summary */}
      {valuationQuery.isLoading ? (
        <CardGridSkeleton count={4} />
      ) : valuationQuery.isError ? (
        <ErrorState error={valuationQuery.error} onRetry={() => void valuationQuery.refetch()} />
      ) : valuationQuery.data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="On-Hand Valuation"
            value={formatCurrency(valuationQuery.data.total_on_hand_value)}
            sublabel={`Available value: ${formatCurrency(valuationQuery.data.total_available_value)}`}
            icon={DollarSign}
            tone="emerald"
          />
          <StatCard
            label="Stocked Products / Warehouses"
            value={`${formatNumber(valuationQuery.data.total_products)} / ${formatNumber(valuationQuery.data.total_warehouses)}`}
            sublabel="Distinct active balances"
            icon={Package}
            tone="indigo"
          />
          <StatCard
            label="Total On Hand / Available"
            value={`${formatNumber(valuationQuery.data.total_quantity_on_hand)} / ${formatNumber(valuationQuery.data.total_available_quantity)}`}
            sublabel="Units across all active SKUs"
            icon={Warehouse}
          />
          <StatCard
            label="Total Reserved"
            value={formatNumber(valuationQuery.data.total_quantity_reserved)}
            sublabel="Units held for confirmed orders"
            tone="amber"
          />
        </div>
      ) : null}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Warehouse Inventory Comparison</CardTitle>
            <CardDescription>
              Available vs reserved stock per active warehouse.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {warehousesQuery.isError ? (
              <ErrorState error={warehousesQuery.error} />
            ) : (
              <WarehouseComparisonChart data={warehousesQuery.data ?? []} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Movement Volume by Type</CardTitle>
            <CardDescription>
              Total movements: {formatNumber(movementsQuery.data?.total_movements ?? 0)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {movementsQuery.isError ? (
              <ErrorState error={movementsQuery.error} />
            ) : (
              <MovementSummaryChart data={movementsQuery.data?.movement_types ?? []} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Low Stock Report */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              Low-Stock Report
            </CardTitle>
            <CardDescription>
              Products whose available quantity (on hand − reserved) is at or below threshold.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="low-stock-threshold" className="text-xs font-medium text-slate-600">
              Threshold
            </label>
            <Input
              id="low-stock-threshold"
              type="number"
              min="0"
              step="1"
              value={threshold}
              onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))}
              className="w-24"
            />
          </div>
        </CardHeader>
        {lowStockQuery.isLoading ? (
          <div className="p-5">
            <TableSkeleton rows={4} columns={5} />
          </div>
        ) : lowStockQuery.isError ? (
          <div className="p-5">
            <ErrorState error={lowStockQuery.error} />
          </div>
        ) : !lowStockQuery.data || lowStockQuery.data.length === 0 ? (
          <CardContent>
            <EmptyState
              title="No low-stock items"
              description={`No active balances have available stock ≤ ${threshold}.`}
              className="py-8"
            />
          </CardContent>
        ) : (
          <TableContainer label="Low stock report" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">On Hand</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStockQuery.data.map((row) => (
                  <TableRow key={`${row.product_id}-${row.warehouse_id}`}>
                    <TableCell className="font-medium text-slate-900">{row.product_name}</TableCell>
                    <TableCell>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                        {row.sku}
                      </code>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {row.warehouse_name} ({row.warehouse_code})
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.quantity_on_hand}</TableCell>
                    <TableCell className="text-right tabular-nums text-amber-700">
                      {row.quantity_reserved}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-rose-700">
                      {row.available_quantity}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* Product Stock Breakdown */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Product Stock Breakdown</CardTitle>
            <CardDescription>
              Inspect stock distribution across warehouses for a specific active product.
            </CardDescription>
          </div>
          <Select
            aria-label="Select product for stock breakdown"
            value={effectiveProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="w-full sm:w-72"
          >
            <option value="">Select active product…</option>
            {activeProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </Select>
        </CardHeader>
        {!effectiveProductId ? (
          <CardContent>
            <EmptyState
              title="No active products selected"
              description="Create an active product to inspect its multi-warehouse distribution."
              className="py-8"
            />
          </CardContent>
        ) : productStockQuery.isLoading ? (
          <div className="p-5">
            <TableSkeleton rows={3} columns={4} />
          </div>
        ) : productStockQuery.isError ? (
          <div className="p-5">
            <ErrorState error={productStockQuery.error} />
          </div>
        ) : productStockQuery.data ? (
          <div>
            <div className="grid grid-cols-2 gap-4 border-b border-slate-100 bg-slate-50/50 px-5 py-3 text-xs sm:grid-cols-4">
              <div>
                <span className="text-slate-500">Unit Price: </span>
                <span className="font-semibold text-slate-900">
                  {formatCurrency(productStockQuery.data.unit_price)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">On Hand: </span>
                <span className="font-semibold text-slate-900">
                  {formatNumber(productStockQuery.data.total_quantity_on_hand)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Reserved: </span>
                <span className="font-semibold text-amber-700">
                  {formatNumber(productStockQuery.data.total_quantity_reserved)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Available: </span>
                <span className="font-semibold text-emerald-700">
                  {formatNumber(productStockQuery.data.total_available_quantity)}
                </span>
              </div>
            </div>
            {productStockQuery.data.warehouses.length === 0 ? (
              <CardContent>
                <EmptyState
                  title="No warehouse stock for this product"
                  description="Adjust stock on the Inventory page to allocate units to a warehouse."
                  className="py-8"
                />
              </CardContent>
            ) : (
              <TableContainer label="Product warehouse breakdown" className="border-0 rounded-none shadow-none">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Warehouse</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead className="text-right">On Hand</TableHead>
                      <TableHead className="text-right">Reserved</TableHead>
                      <TableHead className="text-right">Available</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productStockQuery.data.warehouses.map((w) => (
                      <TableRow key={w.warehouse_id}>
                        <TableCell className="font-medium text-slate-900">
                          {w.warehouse_name}
                        </TableCell>
                        <TableCell>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                            {w.warehouse_code}
                          </code>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{w.quantity_on_hand}</TableCell>
                        <TableCell className="text-right tabular-nums text-amber-700">
                          {w.quantity_reserved}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                          {w.available_quantity}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

