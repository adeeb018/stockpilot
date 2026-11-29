import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Plus, Power, Search, Warehouse as WarehouseIcon } from "lucide-react";
import { analyticsApi } from "@/api/analytics.api";
import { warehousesApi } from "@/api/warehouses.api";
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
import { WarehouseFormModal } from "@/features/warehouses/WarehouseFormModal";
import type { WarehouseResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";
import { formatNumber } from "@/utils/format";

const PAGE_LIMIT = 20;

export function WarehousesPage() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission("warehouse.create");
  const canUpdate = hasPermission("warehouse.update");
  const hasAnalytics = hasPermission("analytics.read");

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [offset, setOffset] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseResponse | null>(null);
  const [toggleTarget, setToggleTarget] = useState<WarehouseResponse | null>(null);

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
    search: debouncedSearch || undefined,
    is_active: statusFilter === "all" ? undefined : statusFilter === "active",
  };

  const warehousesQuery = useQuery({
    queryKey: queryKeys.warehouses.list(listParams),
    queryFn: () => warehousesApi.list(listParams),
  });

  const warehouseSummaryQuery = useQuery({
    queryKey: queryKeys.analytics.warehouses,
    queryFn: analyticsApi.getWarehouseSummaries,
    enabled: hasAnalytics,
    retry: false,
  });

  const summaryByWarehouseId = new Map(
    (warehouseSummaryQuery.data ?? []).map((item) => [item.warehouse_id, item]),
  );

  const toggleStatusMutation = useMutation({
    mutationFn: (warehouse: WarehouseResponse) =>
      warehousesApi.update(warehouse.id, { is_active: !warehouse.is_active }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.warehouses.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        updated.is_active ? "Warehouse activated" : "Warehouse deactivated",
        `${updated.name} (${updated.code})`,
      );
      setToggleTarget(null);
    },
    onError: (err) => {
      toast.error("Status update failed", parseApiError(err).message);
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouses"
        description="Manage storage facilities, operational status, and warehouse inventory summaries."
        actions={
          canCreate && (
            <Button
              onClick={() => {
                setEditingWarehouse(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New warehouse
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
              placeholder="Search by warehouse name or code…"
              aria-label="Search warehouses"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="warehouse-status-filter" className="text-xs font-medium text-slate-600">
              Status
            </label>
            <Select
              id="warehouse-status-filter"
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

      {warehousesQuery.isLoading ? (
        <TableSkeleton rows={5} columns={6} />
      ) : warehousesQuery.isError ? (
        <ErrorState error={warehousesQuery.error} onRetry={() => void warehousesQuery.refetch()} />
      ) : warehousesQuery.data && warehousesQuery.data.items.length === 0 ? (
        <EmptyState
          icon={WarehouseIcon}
          title={debouncedSearch || statusFilter !== "all" ? "No matching warehouses" : "No warehouses yet"}
          description={
            debouncedSearch || statusFilter !== "all"
              ? "Adjust your search or status filter."
              : "Create your first warehouse facility to start stocking products."
          }
          action={
            canCreate && !debouncedSearch && statusFilter === "all" ? (
              <Button
                onClick={() => {
                  setEditingWarehouse(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create warehouse
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TableContainer label="Warehouses list" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Warehouse</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Address</TableHead>
                  {hasAnalytics && (
                    <>
                      <TableHead className="text-right">SKUs</TableHead>
                      <TableHead className="text-right">Available</TableHead>
                    </>
                  )}
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {warehousesQuery.data?.items.map((wh) => {
                  const summary = summaryByWarehouseId.get(wh.id);
                  return (
                    <TableRow key={wh.id}>
                      <TableCell>
                        <Link
                          to={`/warehouses/${wh.id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {wh.name}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                          {wh.code}
                        </code>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-slate-500">
                        {wh.address || "—"}
                      </TableCell>
                      {hasAnalytics && (
                        <>
                          <TableCell className="text-right tabular-nums text-slate-700">
                            {summary ? formatNumber(summary.product_count) : "—"}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums text-emerald-700">
                            {summary ? formatNumber(summary.total_available_quantity) : "—"}
                          </TableCell>
                        </>
                      )}
                      <TableCell>
                        <ActiveStatusBadge isActive={wh.is_active} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Link
                            to={`/warehouses/${wh.id}`}
                            aria-label={`View ${wh.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </Link>
                          {canUpdate && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Edit ${wh.name}`}
                                onClick={() => {
                                  setEditingWarehouse(wh);
                                  setFormOpen(true);
                                }}
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={
                                  wh.is_active ? `Deactivate ${wh.name}` : `Activate ${wh.name}`
                                }
                                onClick={() => setToggleTarget(wh)}
                              >
                                <Power
                                  className={`h-4 w-4 ${
                                    wh.is_active ? "text-slate-500" : "text-emerald-600"
                                  }`}
                                  aria-hidden="true"
                                />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          {warehousesQuery.data && (
            <Pagination
              total={warehousesQuery.data.total}
              limit={warehousesQuery.data.limit}
              offset={warehousesQuery.data.offset}
              onPageChange={setOffset}
            />
          )}
        </Card>
      )}

      <WarehouseFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingWarehouse(null);
        }}
        warehouse={editingWarehouse}
      />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => {
          if (toggleTarget) toggleStatusMutation.mutate(toggleTarget);
        }}
        isLoading={toggleStatusMutation.isPending}
        variant={toggleTarget?.is_active ? "destructive" : "primary"}
        title={toggleTarget?.is_active ? "Deactivate warehouse?" : "Activate warehouse?"}
        description={
          toggleTarget?.is_active
            ? "Inactive warehouses cannot receive stock adjustments, transfers, or new stock reservations. Existing reservations can still be released."
            : "Activating this warehouse allows stock operations and reservations."
        }
        confirmLabel={toggleTarget?.is_active ? "Deactivate" : "Activate"}
        details={
          toggleTarget && (
            <div>
              <p className="font-medium text-slate-900">{toggleTarget.name}</p>
              <p className="font-mono text-slate-500">Code: {toggleTarget.code}</p>
            </div>
          )
        }
      />
    </div>
  );
}

