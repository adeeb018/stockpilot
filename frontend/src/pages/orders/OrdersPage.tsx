import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Eye, Plus, Search } from "lucide-react";
import { ordersApi } from "@/api/orders.api";
import { productsApi } from "@/api/products.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { OrderStatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/LoadingSkeleton";
import { Pagination } from "@/components/common/Pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { CreateOrderModal } from "@/features/orders/CreateOrderModal";
import { formatCurrency, formatDateTime } from "@/utils/format";

const PAGE_LIMIT = 20;

export function OrdersPage() {
  const navigate = useNavigate();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission("order.create");

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const listParams = {
    limit: PAGE_LIMIT,
    offset,
    status: statusFilter || undefined,
    search: debouncedSearch || undefined,
  };

  const ordersQuery = useQuery({
    queryKey: queryKeys.orders.list(listParams),
    queryFn: () => ordersApi.list(listParams),
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({ limit: 100 }),
    queryFn: () => productsApi.list({ limit: 100 }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Manage order lifecycle from Draft → Confirmed → Stock Reserved → Fulfilled or Cancelled."
        actions={
          canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New order
            </Button>
          )
        }
      />

      <Card className="p-4">
        <search className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by order number…"
              aria-label="Search orders"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="order-status-filter" className="text-xs font-medium text-slate-600">
              Status
            </label>
            <Select
              id="order-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setOffset(0);
              }}
              className="w-40"
            >
              <option value="">All statuses</option>
              <option value="DRAFT">DRAFT</option>
              <option value="CONFIRMED">CONFIRMED</option>
              <option value="FULFILLED">FULFILLED</option>
              <option value="CANCELLED">CANCELLED</option>
            </Select>
          </div>
        </search>
      </Card>

      {ordersQuery.isLoading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : ordersQuery.isError ? (
        <ErrorState error={ordersQuery.error} onRetry={() => void ordersQuery.refetch()} />
      ) : ordersQuery.data && ordersQuery.data.items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={debouncedSearch || statusFilter ? "No matching orders" : "No orders yet"}
          description={
            debouncedSearch || statusFilter
              ? "Try clearing your search or status filter."
              : "Create your first draft order to start reserving and fulfilling inventory."
          }
          action={
            canCreate && !debouncedSearch && !statusFilter ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create order
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TableContainer label="Orders list" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order Number</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total Amount</TableHead>
                  <TableHead>Created At</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordersQuery.data?.items.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Link
                        to={`/orders/${order.id}`}
                        className="font-medium text-slate-900 hover:text-indigo-600"
                      >
                        {order.order_number}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <OrderStatusBadge status={order.status} />
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-slate-900">
                      {formatCurrency(order.total_amount)}
                    </TableCell>
                    <TableCell className="text-xs text-slate-500">
                      {formatDateTime(order.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        to={`/orders/${order.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Inspect
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {ordersQuery.data && (
            <Pagination
              total={ordersQuery.data.total}
              limit={ordersQuery.data.limit}
              offset={ordersQuery.data.offset}
              onPageChange={setOffset}
            />
          )}
        </Card>
      )}

      <CreateOrderModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        products={productsQuery.data?.items ?? []}
        onCreated={(orderId) => navigate(`/orders/${orderId}`)}
      />
    </div>
  );
}

