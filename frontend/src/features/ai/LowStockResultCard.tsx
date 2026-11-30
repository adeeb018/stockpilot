import { Link } from "react-router-dom";
import { AlertTriangle, Info } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { LowStockToolData } from "@/types/api";
import { formatNumber } from "@/utils/format";

interface LowStockResultCardProps {
  data: LowStockToolData;
}

export function LowStockResultCard({ data }: LowStockResultCardProps) {
  if (data.status === "unsupported_filters" && data.message) {
    return (
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
        <span>{data.message}</span>
      </div>
    );
  }

  const items = Array.isArray(data.items) ? data.items : null;
  if (!items) return null;

  const thresholdValue = data.threshold;
  const countValue = data.count ?? items.length;

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-800">Low-Stock Results</span>
          </div>
          <span className="text-[11px] text-slate-500">
            Each row represents a product&apos;s stock in a specific warehouse
          </span>
        </div>

        <dl className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
          {thresholdValue !== undefined && (
            <div className="flex items-center gap-1.5">
              <dt className="text-slate-500">Threshold:</dt>
              <dd className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-800">
                ≤ {formatNumber(thresholdValue)}
              </dd>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <dt className="text-slate-500">Records found:</dt>
            <dd className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
              {formatNumber(countValue)}
            </dd>
          </div>
        </dl>
      </div>

      {items.length === 0 ? (
        <p className="px-3.5 py-3 text-xs text-slate-500">
          No active warehouse stock balances found
          {thresholdValue !== undefined ? ` with available quantity ≤ ${formatNumber(thresholdValue)}` : ""}.
        </p>
      ) : (
        <TableContainer
          label="AI low stock results by warehouse"
          className="border-0 rounded-none shadow-none max-h-72"
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">On Hand</TableHead>
                <TableHead className="text-right">Reserved</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead className="text-right">Threshold</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item, idx) => (
                <TableRow key={`${item.product_id}-${item.warehouse_id}-${idx}`}>
                  <TableCell>
                    <Link
                      to={`/products/${item.product_id}`}
                      className="text-xs font-medium text-slate-900 hover:text-indigo-600"
                    >
                      {item.product_name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                      {item.sku}
                    </code>
                  </TableCell>
                  <TableCell className="text-xs text-slate-700">
                    <Link
                      to={`/warehouses/${item.warehouse_id}`}
                      className="hover:text-indigo-600"
                    >
                      <span>{item.warehouse_name}</span>{" "}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({item.warehouse_code})
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums">
                    {formatNumber(item.quantity_on_hand)}
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums text-amber-700">
                    {formatNumber(item.quantity_reserved)}
                  </TableCell>
                  <TableCell className="text-right text-xs font-semibold tabular-nums text-rose-700">
                    {formatNumber(item.available_quantity)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-[11px] tabular-nums text-slate-500">
                    {item.threshold !== undefined
                      ? `≤ ${formatNumber(item.threshold)}`
                      : thresholdValue !== undefined
                        ? `≤ ${formatNumber(thresholdValue)}`
                        : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}
