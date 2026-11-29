import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  DollarSign,
  Package,
  ShieldCheck,
  Warehouse,
} from "lucide-react";
import { analyticsApi } from "@/api/analytics.api";
import { inventoryApi } from "@/api/inventory.api";
import { productsApi } from "@/api/products.api";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { MovementTypeBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState, PermissionNotice } from "@/components/common/ErrorState";
import { CardGridSkeleton, TableSkeleton } from "@/components/common/LoadingSkeleton";
import { StatCard } from "@/components/common/StatCard";
import { WarehouseComparisonChart } from "@/components/charts/WarehouseComparisonChart";
import { MovementSummaryChart } from "@/components/charts/MovementSummaryChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  LowStockItemResponse,
  MovementTypeSummaryResponse,
  WarehouseInventorySummaryResponse,
} from "@/types/api";
import {
  computeAvailableQuantity,
  formatCurrency,
  formatDateTime,
  formatNumber,
  shortId,
  toNumber,
} from "@/utils/format";

const DEFAULT_LOW_STOCK_THRESHOLD = 10;

export function OverviewPage() {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnalytics = hasPermission("analytics.read");

  // Operational endpoints (always accessible to standard Owner/Operator roles)
  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: () => productsApi.list({ limit: 100 }),
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.warehouses.list({ limit: 100 }),
    queryFn: () => warehousesApi.list({ limit: 100 }),
  });

  const balancesQuery = useQuery({
    queryKey: queryKeys.inventory.balances({ limit: 100 }),
    queryFn: () => inventoryApi.getBalances({ limit: 100 }),
  });

  const movementsQuery = useQuery({
    queryKey: queryKeys.inventory.movements({ limit: 100 }),
    queryFn: () => inventoryApi.getMovements({ limit: 100 }),
  });

  // Dedicated analytics endpoints (require analytics.read permission)
  const valuationQuery = useQuery({
    queryKey: queryKeys.analytics.valuation,
    queryFn: analyticsApi.getValuation,
    enabled: hasAnalytics,
    retry: false,
  });

  const lowStockQuery = useQuery({
    queryKey: queryKeys.analytics.lowStock({ threshold: DEFAULT_LOW_STOCK_THRESHOLD }),
    queryFn: () => analyticsApi.getLowStock({ threshold: DEFAULT_LOW_STOCK_THRESHOLD, limit: 10 }),
    enabled: hasAnalytics,
    retry: false,
  });

  const warehouseSummaryQuery = useQuery({
    queryKey: queryKeys.analytics.warehouses,
    queryFn: analyticsApi.getWarehouseSummaries,
    enabled: hasAnalytics,
    retry: false,
  });

  const movementSummaryQuery = useQuery({
    queryKey: queryKeys.analytics.movements,
    queryFn: analyticsApi.getMovementSummary,
    enabled: hasAnalytics,
    retry: false,
  });

  const products = productsQuery.data?.items ?? [];
  const warehouses = warehousesQuery.data?.items ?? [];
  const balances = balancesQuery.data ?? [];
  const movements = movementsQuery.data ?? [];

  const productMap = new Map(products.map((p) => [p.id, p]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  // Derive real summaries from fetched operational records when analytics.read is absent
  const fallbackOnHand = balances.reduce((s, b) => s + b.quantity_on_hand, 0);
  const fallbackReserved = balances.reduce((s, b) => s + b.quantity_reserved, 0);
  const fallbackAvailable = computeAvailableQuantity(fallbackOnHand, fallbackReserved);
  const fallbackOnHandValue = balances.reduce((s, b) => {
    const product = productMap.get(b.product_id);
    return s + b.quantity_on_hand * toNumber(product?.unit_price);
  }, 0);

  const fallbackWarehouseSummaries: WarehouseInventorySummaryResponse[] = warehouses
    .filter((w) => w.is_active)
    .map((w) => {
      const whBalances = balances.filter((b) => b.warehouse_id === w.id);
      const onHand = whBalances.reduce((s, b) => s + b.quantity_on_hand, 0);
      const reserved = whBalances.reduce((s, b) => s + b.quantity_reserved, 0);
      return {
        warehouse_id: w.id,
        warehouse_code: w.code,
        warehouse_name: w.name,
        product_count: whBalances.length,
        total_quantity_on_hand: onHand,
        total_quantity_reserved: reserved,
        total_available_quantity: computeAvailableQuantity(onHand, reserved),
      };
    });

  const fallbackLowStock: LowStockItemResponse[] = balances
    .map((b) => {
      const product = productMap.get(b.product_id);
      const warehouse = warehouseMap.get(b.warehouse_id);
      const available = computeAvailableQuantity(b.quantity_on_hand, b.quantity_reserved);
      if (!product?.is_active || !warehouse?.is_active || available > DEFAULT_LOW_STOCK_THRESHOLD) {
        return null;
      }
      return {
        product_id: b.product_id,
        sku: product.sku,
        product_name: product.name,
        warehouse_id: b.warehouse_id,
        warehouse_code: warehouse.code,
        warehouse_name: warehouse.name,
        quantity_on_hand: b.quantity_on_hand,
        quantity_reserved: b.quantity_reserved,
        available_quantity: available,
        threshold: DEFAULT_LOW_STOCK_THRESHOLD,
      };
    })
    .filter((item): item is LowStockItemResponse => item !== null)
    .sort((a, b) => a.available_quantity - b.available_quantity)
    .slice(0, 10);

  const fallbackMovementSummary: MovementTypeSummaryResponse[] = Object.values(
    movements.reduce<Record<string, MovementTypeSummaryResponse>>((acc, mov) => {
      const current = acc[mov.movement_type] ?? {
        movement_type: mov.movement_type,
        movement_count: 0,
        quantity_in: 0,
        quantity_out: 0,
        net_quantity_delta: 0,
      };
      current.movement_count += 1;
      if (mov.quantity_delta > 0) current.quantity_in += mov.quantity_delta;
      if (mov.quantity_delta < 0) current.quantity_out += -mov.quantity_delta;
      current.net_quantity_delta += mov.quantity_delta;
      acc[mov.movement_type] = current;
      return acc;
    }, {}),
  );

  const valuation = valuationQuery.data;
  const totalProducts = productsQuery.data?.total ?? valuation?.total_products ?? 0;
  const totalWarehouses = warehousesQuery.data?.total ?? valuation?.total_warehouses ?? 0;
  const totalOnHand = valuation?.total_quantity_on_hand ?? fallbackOnHand;
  const totalReserved = valuation?.total_quantity_reserved ?? fallbackReserved;
  const totalAvailable = valuation?.total_available_quantity ?? fallbackAvailable;
  const totalValuation = valuation?.total_on_hand_value ?? fallbackOnHandValue;

  const lowStockItems = hasAnalytics ? (lowStockQuery.data ?? []) : fallbackLowStock;
  const warehouseSummaries = hasAnalytics
    ? (warehouseSummaryQuery.data ?? [])
    : fallbackWarehouseSummaries;
  const movementSummaries = hasAnalytics
    ? (movementSummaryQuery.data?.movement_types ?? [])
    : fallbackMovementSummary;

  const isCoreLoading =
    productsQuery.isLoading ||
    warehousesQuery.isLoading ||
    balancesQuery.isLoading ||
    movementsQuery.isLoading;

  const coreError =
    productsQuery.error || warehousesQuery.error || balancesQuery.error || movementsQuery.error;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Real-time tenant inventory valuation, stock health, and ledger activity."
        actions={
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            Detailed analytics
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      {!hasAnalytics && (
        <PermissionNotice
          permission="analytics.read"
          feature="Dedicated backend analytics endpoints (/inventory/analytics/*)"
        />
      )}

      {coreError && <ErrorState error={coreError} />}

      {isCoreLoading ? (
        <CardGridSkeleton count={6} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="Total Products"
            value={formatNumber(totalProducts)}
            sublabel="Catalog SKUs in organization"
            icon={Package}
            tone="indigo"
          />
          <StatCard
            label="Total Warehouses"
            value={formatNumber(totalWarehouses)}
            sublabel="Registered storage facilities"
            icon={Warehouse}
          />
          <StatCard
            label="Inventory Valuation"
            value={formatCurrency(totalValuation)}
            sublabel={
              valuation
                ? `Available value: ${formatCurrency(valuation.total_available_value)}`
                : "Computed from active balances & prices"
            }
            icon={DollarSign}
            tone="emerald"
          />
          <StatCard
            label="Total Stock Quantity"
            value={formatNumber(totalOnHand)}
            sublabel="Physical units on hand"
            icon={Boxes}
          />
          <StatCard
            label="Available Stock"
            value={formatNumber(totalAvailable)}
            sublabel="On hand minus reserved"
            icon={Boxes}
            tone="emerald"
          />
          <StatCard
            label="Reserved Stock"
            value={formatNumber(totalReserved)}
            sublabel="Held for active order reservations"
            icon={ShieldCheck}
            tone="amber"
          />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Warehouse Inventory Summary</CardTitle>
            <CardDescription>
              Available vs reserved units across active warehouses.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WarehouseComparisonChart data={warehouseSummaries} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Inventory Movement Summary</CardTitle>
            <CardDescription>
              Inbound vs outbound stock quantities grouped by movement type.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MovementSummaryChart data={movementSummaries} />
          </CardContent>
        </Card>
      </div>

      {/* Low Stock & Recent Movements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                Low-Stock Products (≤ {DEFAULT_LOW_STOCK_THRESHOLD})
              </CardTitle>
              <CardDescription>
                Active balances with available quantity at or below threshold.
              </CardDescription>
            </div>
            <Link
              to="/inventory"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Adjust stock →
            </Link>
          </CardHeader>
          {lowStockQuery.isLoading ? (
            <div className="p-5">
              <TableSkeleton rows={4} columns={4} />
            </div>
          ) : lowStockItems.length === 0 ? (
            <CardContent>
              <EmptyState
                title="No low-stock alerts"
                description={`All active balances currently have more than ${DEFAULT_LOW_STOCK_THRESHOLD} available units.`}
                className="py-8"
              />
            </CardContent>
          ) : (
            <TableContainer label="Low stock alerts" className="border-0 rounded-none shadow-none">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead className="text-right">Available</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lowStockItems.map((item) => (
                    <TableRow key={`${item.product_id}-${item.warehouse_id}`}>
                      <TableCell>
                        <Link
                          to={`/products/${item.product_id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {item.product_name}
                        </Link>
                        <p className="font-mono text-[11px] text-slate-500">{item.sku}</p>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {item.warehouse_name} ({item.warehouse_code})
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-amber-700">
                        {formatNumber(item.available_quantity)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Inventory Movements</CardTitle>
              <CardDescription>Latest entries in the append-only stock ledger.</CardDescription>
            </div>
            <Link
              to="/movements"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              View all →
            </Link>
          </CardHeader>
          {movementsQuery.isLoading ? (
            <div className="p-5">
              <TableSkeleton rows={4} columns={4} />
            </div>
          ) : movements.length === 0 ? (
            <CardContent>
              <EmptyState
                title="No movements yet"
                description="Stock adjustments, transfers, and fulfillments will appear here."
                className="py-8"
              />
            </CardContent>
          ) : (
            <TableContainer label="Recent movements" className="border-0 rounded-none shadow-none">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Delta</TableHead>
                    <TableHead>Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movements.slice(0, 8).map((mov) => {
                    const prod = productMap.get(mov.product_id);
                    return (
                      <TableRow key={mov.id}>
                        <TableCell>
                          <MovementTypeBadge type={mov.movement_type} />
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-800">
                          {prod ? `${prod.name} (${prod.sku})` : shortId(mov.product_id)}
                        </TableCell>
                        <TableCell
                          className={`text-right font-semibold tabular-nums ${
                            mov.quantity_delta > 0 ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {mov.quantity_delta > 0 ? `+${mov.quantity_delta}` : mov.quantity_delta}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(mov.created_at)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>
      </div>
    </div>
  );
}

