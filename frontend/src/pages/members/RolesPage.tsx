import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock, Pencil, Plus, ShieldCheck } from "lucide-react";
import { organizationsApi } from "@/api/organizations.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState, PermissionNotice } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/LoadingSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RoleFormModal } from "@/features/members/RoleFormModal";
import { TeamTabs } from "@/features/members/TeamTabs";
import type { RoleResponse } from "@/types/api";

export function RolesPage() {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageRoles = hasPermission("role.manage");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleResponse | null>(null);

  const rolesQuery = useQuery({
    queryKey: queryKeys.organizations.roles,
    queryFn: organizationsApi.listRoles,
    enabled: canManageRoles,
    retry: false,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team & Access Control"
        description="Create custom roles, configure granular permissions, and assign them to organization members."
        actions={
          canManageRoles && (
            <Button
              onClick={() => {
                setEditingRole(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create role
            </Button>
          )
        }
      />

      <TeamTabs />

      {!canManageRoles ? (
        <PermissionNotice
          permission="role.manage"
          feature="Roles & Permissions Management"
        />
      ) : rolesQuery.isLoading ? (
        <TableSkeleton rows={4} columns={4} />
      ) : rolesQuery.isError ? (
        <ErrorState error={rolesQuery.error} onRetry={() => void rolesQuery.refetch()} />
      ) : !rolesQuery.data || rolesQuery.data.items.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No roles found"
          description="Create custom roles to assign scoped permissions to new organization members."
          action={
            <Button
              onClick={() => {
                setEditingRole(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create role
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TableContainer label="Organization roles" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rolesQuery.data.items.map((role) => {
                  const isOwner = role.name.toLowerCase() === "owner";
                  return (
                    <TableRow key={role.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{role.name}</span>
                          {isOwner && (
                            <Badge variant="indigo" className="text-[10px]">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              System
                            </Badge>
                          )}
                        </div>
                        <code className="mt-0.5 block font-mono text-[11px] text-slate-400">
                          {role.id}
                        </code>
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-slate-600">
                        {role.description || "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 max-w-md">
                          {role.permission_codes.slice(0, 5).map((code) => (
                            <Badge key={code} variant="default" className="font-mono text-[10px]">
                              {code}
                            </Badge>
                          ))}
                          {role.permission_codes.length > 5 && (
                            <Badge variant="indigo" className="text-[10px]">
                              +{role.permission_codes.length - 5} more
                            </Badge>
                          )}
                          {role.permission_codes.length === 0 && (
                            <span className="text-xs text-slate-400">No permissions</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingRole(role);
                            setModalOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          {isOwner ? "View" : "Edit permissions"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <RoleFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingRole(null);
        }}
        role={editingRole}
      />
    </div>
  );
}
