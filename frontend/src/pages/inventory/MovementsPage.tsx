import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight } from "lucide-react";
import { inventoryApi } from "@/api/inventory.api";
import { productsApi } from "@/api/products.api";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { PageHeader } from "@/components/common/PageHeader";
import { MovementTypeBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/LoadingSkeleton";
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
import { formatDateTime, shortId } from "@/utils/format";

const LIMIT = 50;

export function MovementsPage() {
  const [warehouseFilter, setWarehouseFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [offset, setOffset] = useState(0);

  const movementsQuery = useQuery({
    queryKey: queryKeys.inventory.movements({
      warehouse_id: warehouseFilter || undefined,
      product_id: productFilter || undefined,
      limit: LIMIT,
      offset,
    }),
    queryFn: () =>
      inventoryApi.getMovements({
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

  const movements = movementsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Movements"
        description="Append-only inventory audit ledger across adjustments, transfers, and order fulfillments."
      />

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="mov-wh-filter" className="text-xs font-medium text-slate-600">
              Warehouse
            </label>
            <Select
              id="mov-wh-filter"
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
            <label htmlFor="mov-prod-filter" className="text-xs font-medium text-slate-600">
              Product
            </label>
            <Select
              id="mov-prod-filter"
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
      </Card>

      {movementsQuery.isLoading ? (
        <TableSkeleton rows={6} columns={6} />
      ) : movementsQuery.isError ? (
        <ErrorState error={movementsQuery.error} onRetry={() => void movementsQuery.refetch()} />
      ) : movements.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No stock movements recorded"
          description="Movements are appended automatically whenever stock is adjusted, transferred, or fulfilled."
        />
      ) : (
        <Card className="overflow-hidden">
          <TableContainer label="Stock movement ledger" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Movement Type</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">Delta</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((m) => {
                  const product = productMap.get(m.product_id);
                  const warehouse = warehouseMap.get(m.warehouse_id);
                  return (
                    <TableRow key={m.id}>
                      <TableCell>
                        <MovementTypeBadge type={m.movement_type} />
                      </TableCell>
                      <TableCell>
                        <Link
                          to={`/products/${m.product_id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {product ? `${product.name} (${product.sku})` : shortId(m.product_id)}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Link
                          to={`/warehouses/${m.warehouse_id}`}
                          className="text-slate-700 hover:text-indigo-600"
                        >
                          {warehouse ? `${warehouse.name} (${warehouse.code})` : shortId(m.warehouse_id)}
                        </Link>
                      </TableCell>
                      <TableCell
                        className={`text-right font-semibold tabular-nums ${
                          m.quantity_delta > 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        <span>{m.reference_type ?? "—"}</span>
                        {m.reference_id && (
                          <code className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
                            {shortId(m.reference_id)}
                          </code>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(m.created_at)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              Showing {movements.length} movements (offset {offset})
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
                disabled={movements.length < LIMIT}
                onClick={() => setOffset(offset + LIMIT)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

