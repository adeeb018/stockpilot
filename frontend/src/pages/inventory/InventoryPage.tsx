import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Boxes, PlusCircle, SlidersHorizontal } from "lucide-react";
import { inventoryApi } from "@/api/inventory.api";
import { productsApi } from "@/api/products.api";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { CardGridSkeleton, TableSkeleton } from "@/components/common/LoadingSkeleton";
import { StatCard } from "@/components/common/StatCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StockAdjustmentModal } from "@/features/inventory/StockAdjustmentModal";
import { StockTransferModal } from "@/features/inventory/StockTransferModal";
import { computeAvailableQuantity, formatCurrency, formatNumber, toNumber } from "@/utils/format";

const LIMIT = 50;

export function InventoryPage() {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canAdjust = hasPermission("inventory.adjust");

  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [offset, setOffset] = useState(0);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [presetProduct, setPresetProduct] = useState("");
  const [presetWarehouse, setPresetWarehouse] = useState("");

  const balancesQuery = useQuery({
    queryKey: queryKeys.inventory.balances({
      warehouse_id: warehouseFilter || undefined,
      product_id: productFilter || undefined,
      limit: LIMIT,
      offset,
    }),
    queryFn: () =>
      inventoryApi.getBalances({
        warehouse_id: warehouseFilter || undefined,
        product_id: productFilter || undefined,
        limit: LIMIT,
        offset,
      }),
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: () => productsApi.list({ limit: 100 }),
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.warehouses.list({ limit: 100 }),
    queryFn: () => warehousesApi.list({ limit: 100 }),
  });

  const products = productsQuery.data?.items ?? [];
  const warehouses = warehousesQuery.data?.items ?? [];

  const productMap = new Map(products.map((p) => [p.id, p]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  const balances = balancesQuery.data ?? [];
  const totalOnHand = balances.reduce((s, b) => s + b.quantity_on_hand, 0);
  const totalReserved = balances.reduce((s, b) => s + b.quantity_reserved, 0);
  const totalAvailable = computeAvailableQuantity(totalOnHand, totalReserved);
  const visibleValuation = balances.reduce((s, b) => {
    const product = productMap.get(b.product_id);
    return s + b.quantity_on_hand * toNumber(product?.unit_price);
  }, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Balances"
        description="Real-time on-hand, reserved, and available stock (Available = On Hand − Reserved)."
        actions={
          canAdjust && (
            <>
              <Button
                variant="outline"
                onClick={() => setTransferOpen(true)}
                disabled={warehouses.filter((w) => w.is_active).length < 2}
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                Transfer stock
              </Button>
              <Button
                onClick={() => {
                  setPresetProduct("");
                  setPresetWarehouse("");
                  setAdjustOpen(true);
                }}
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Adjust stock
              </Button>
            </>
          )
        }
      />

      {balancesQuery.isLoading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="On Hand (Visible)"
            value={formatNumber(totalOnHand)}
            sublabel={`${balances.length} balance records`}
            icon={Boxes}
          />
          <StatCard
            label="Reserved (Visible)"
            value={formatNumber(totalReserved)}
            sublabel="Locked by active reservations"
            tone="amber"
          />
          <StatCard
            label="Available (Visible)"
            value={formatNumber(totalAvailable)}
            sublabel="On Hand minus Reserved"
            tone="emerald"
          />
          <StatCard
            label="On-Hand Value (Visible)"
            value={formatCurrency(visibleValuation)}
            sublabel="Computed from catalog unit prices"
            tone="indigo"
          />
        </div>
      )}

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="inv-wh-filter" className="text-xs font-medium text-slate-600">
                Warehouse
              </label>
              <Select
                id="inv-wh-filter"
                value={warehouseFilter}
                onChange={(e) => {
                  setWarehouseFilter(e.target.value);
                  setOffset(0);
                }}
                className="w-52"
              >
                <option value="">All warehouses</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="inv-prod-filter" className="text-xs font-medium text-slate-600">
                Product
              </label>
              <Select
                id="inv-prod-filter"
                value={productFilter}
                onChange={(e) => {
                  setProductFilter(e.target.value);
                  setOffset(0);
                }}
                className="w-56"
              >
                <option value="">All products</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <Link
            to="/movements"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            View full movement ledger →
          </Link>
        </div>
      </Card>

      {balancesQuery.isLoading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : balancesQuery.isError ? (
        <ErrorState error={balancesQuery.error} onRetry={() => void balancesQuery.refetch()} />
      ) : balances.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No inventory balances found"
          description={
            warehouseFilter || productFilter
              ? "No stock balances match your selected filters."
              : "Perform a stock adjustment to initialize inventory in a warehouse."
          }
          action={
            canAdjust ? (
              <Button
                onClick={() => {
                  setPresetProduct(productFilter);
                  setPresetWarehouse(warehouseFilter);
                  setAdjustOpen(true);
                }}
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Adjust stock
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TableContainer label="Inventory balances" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">On Hand</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  {canAdjust && <TableHead className="text-right">Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {balances.map((b) => {
                  const product = productMap.get(b.product_id);
                  const warehouse = warehouseMap.get(b.warehouse_id);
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
                      <TableCell>
                        <Link
                          to={`/warehouses/${b.warehouse_id}`}
                          className="text-slate-700 hover:text-indigo-600"
                        >
                          {warehouse ? `${warehouse.name} (${warehouse.code})` : b.warehouse_id}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-slate-900">
                        {formatNumber(b.quantity_on_hand)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-amber-700">
                        {formatNumber(b.quantity_reserved)}
                      </TableCell>
                      <TableCell
                        className={`text-right font-semibold tabular-nums ${
                          available <= 10 ? "text-amber-700" : "text-emerald-700"
                        }`}
                      >
                        {formatNumber(available)}
                      </TableCell>
                      {canAdjust && (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setPresetProduct(b.product_id);
                              setPresetWarehouse(b.warehouse_id);
                              setAdjustOpen(true);
                            }}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            Adjust
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              Showing {balances.length} records (offset {offset})
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - LIMIT))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={balances.length < LIMIT}
                onClick={() => setOffset(offset + LIMIT)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <StockAdjustmentModal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        products={products}
        warehouses={warehouses}
        defaultProductId={presetProduct}
        defaultWarehouseId={presetWarehouse}
      />

      <StockTransferModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        products={products}
        warehouses={warehouses}
      />
    </div>
  );
}

