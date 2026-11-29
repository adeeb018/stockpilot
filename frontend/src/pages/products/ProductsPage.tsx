import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Package, Pencil, Plus, Power, Search } from "lucide-react";
import { productsApi } from "@/api/products.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { ActiveStatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/LoadingSkeleton";
import { Pagination } from "@/components/common/Pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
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
import { toast } from "@/components/ui/toast";
import { ProductFormModal } from "@/features/products/ProductFormModal";
import type { ProductResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";
import { formatCurrency, shortId } from "@/utils/format";

const PAGE_LIMIT = 20;

export function ProductsPage() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSearch = searchParams.get("search") ?? "";
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [offset, setOffset] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductResponse | null>(null);
  const [toggleTarget, setToggleTarget] = useState<ProductResponse | null>(null);

  useEffect(() => {
    const paramSearch = searchParams.get("search") ?? "";
    setSearchInput(paramSearch);
    setDebouncedSearch(paramSearch);
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const isActiveParam =
    statusFilter === "all" ? undefined : statusFilter === "active";

  const listParams = {
    limit: PAGE_LIMIT,
    offset,
    search: debouncedSearch || undefined,
    is_active: isActiveParam,
  };

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list(listParams),
    queryFn: () => productsApi.list(listParams),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (product: ProductResponse) =>
      productsApi.update(product.id, { is_active: !product.is_active }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        updated.is_active ? "Product activated" : "Product deactivated",
        `${updated.name} (${updated.sku})`,
      );
      setToggleTarget(null);
    },
    onError: (err) => {
      toast.error("Status update failed", parseApiError(err).message);
    },
  });

  const canCreate = hasPermission("product.create");
  const canUpdate = hasPermission("product.update");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Manage organization-scoped SKUs, pricing, and active catalog status."
        actions={
          canCreate && (
            <Button
              onClick={() => {
                setEditingProduct(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New product
            </Button>
          )
        }
      />

      {/* Filter Bar */}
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
              onChange={(e) => {
                const value = e.target.value;
                setSearchInput(value);
                if (value) {
                  setSearchParams({ search: value }, { replace: true });
                } else {
                  setSearchParams({}, { replace: true });
                }
              }}
              placeholder="Search by product name or SKU…"
              aria-label="Search products"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="product-status-filter" className="text-xs font-medium text-slate-600">
              Status
            </label>
            <Select
              id="product-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "all" | "active" | "inactive");
                setOffset(0);
              }}
              className="w-36"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>
        </search>
      </Card>

      {/* Content */}
      {productsQuery.isLoading ? (
        <TableSkeleton rows={6} columns={6} />
      ) : productsQuery.isError ? (
        <ErrorState error={productsQuery.error} onRetry={() => void productsQuery.refetch()} />
      ) : productsQuery.data && productsQuery.data.items.length === 0 ? (
        <EmptyState
          icon={Package}
          title={debouncedSearch || statusFilter !== "all" ? "No matching products" : "No products yet"}
          description={
            debouncedSearch || statusFilter !== "all"
              ? "Try clearing your search or status filter."
              : "Create your first product SKU to begin tracking inventory balances and orders."
          }
          action={
            canCreate && !debouncedSearch && statusFilter === "all" ? (
              <Button
                onClick={() => {
                  setEditingProduct(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create product
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TableContainer label="Products catalog" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Category ID</TableHead>
                  <TableHead className="text-right">Unit Price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productsQuery.data?.items.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <Link
                        to={`/products/${product.id}`}
                        className="font-medium text-slate-900 hover:text-indigo-600"
                      >
                        {product.name}
                      </Link>
                      {product.description && (
                        <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                          {product.description}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                        {product.sku}
                      </code>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-500">
                      {product.category_id ? shortId(product.category_id) : "Uncategorized"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-slate-900">
                      {formatCurrency(product.unit_price)}
                    </TableCell>
                    <TableCell>
                      <ActiveStatusBadge isActive={product.is_active} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Link
                          to={`/products/${product.id}`}
                          aria-label={`View ${product.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        {canUpdate && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit ${product.name}`}
                              onClick={() => {
                                setEditingProduct(product);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={
                                product.is_active
                                  ? `Deactivate ${product.name}`
                                  : `Activate ${product.name}`
                              }
                              onClick={() => setToggleTarget(product)}
                            >
                              <Power
                                className={`h-4 w-4 ${
                                  product.is_active ? "text-slate-500" : "text-emerald-600"
                                }`}
                                aria-hidden="true"
                              />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {productsQuery.data && (
            <Pagination
              total={productsQuery.data.total}
              limit={productsQuery.data.limit}
              offset={productsQuery.data.offset}
              onPageChange={setOffset}
            />
          )}
        </Card>
      )}

      <ProductFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
        product={editingProduct}
      />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => {
          if (toggleTarget) toggleStatusMutation.mutate(toggleTarget);
        }}
        isLoading={toggleStatusMutation.isPending}
        variant={toggleTarget?.is_active ? "destructive" : "primary"}
        title={toggleTarget?.is_active ? "Deactivate product?" : "Activate product?"}
        description={
          toggleTarget?.is_active
            ? "Inactive products cannot be adjusted, transferred, or added to new/confirmed orders."
            : "Activating this product makes it available for inventory operations and orders again."
        }
        confirmLabel={toggleTarget?.is_active ? "Deactivate" : "Activate"}
        details={
          toggleTarget && (
            <div>
              <p className="font-medium text-slate-900">{toggleTarget.name}</p>
              <p className="font-mono text-slate-500">SKU: {toggleTarget.sku}</p>
            </div>
          )
        }
      />
    </div>
  );
}

