import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Check, MailPlus, Power, UserPlus, Users } from "lucide-react";
import { organizationsApi } from "@/api/organizations.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { ActiveStatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState, PermissionNotice } from "@/components/common/ErrorState";
import { TableSkeleton } from "@/components/common/LoadingSkeleton";
import { Pagination } from "@/components/common/Pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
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
import { AddMemberModal, type DiscoveredRole } from "@/features/members/AddMemberModal";
import { InviteMemberModal } from "@/features/members/InviteMemberModal";
import { TeamTabs } from "@/features/members/TeamTabs";
import type { OrganizationMemberResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";
import { shortId } from "@/utils/format";

const PAGE_LIMIT = 20;

export function MembersPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageMembers = hasPermission("member.manage");

  const [offset, setOffset] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<OrganizationMemberResponse | null>(null);
  const [copiedRoleId, setCopiedRoleId] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: queryKeys.organizations.members({ limit: PAGE_LIMIT, offset }),
    queryFn: () => organizationsApi.listMembers({ limit: PAGE_LIMIT, offset }),
    enabled: canManageMembers,
    retry: false,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (member: OrganizationMemberResponse) =>
      organizationsApi.updateMemberStatus(member.id, { is_active: !member.is_active }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.organizations.all });
      toast.success(
        updated.is_active ? "Member activated" : "Member deactivated",
        `${updated.full_name} (${updated.email})`,
      );
      setToggleTarget(null);
    },
    onError: (err) => {
      toast.error("Status update failed", parseApiError(err).message);
      setToggleTarget(null);
    },
  });

  const handleCopyRoleId = async (roleId: string) => {
    try {
      await navigator.clipboard.writeText(roleId);
      setCopiedRoleId(roleId);
      setTimeout(() => setCopiedRoleId(null), 1500);
    } catch {
      toast.info("Role UUID", roleId);
    }
  };

  if (!canManageMembers) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Team Members"
          description="Manage organization memberships and active access status."
        />
        <PermissionNotice
          permission="member.manage"
          feature="Organization Member Management"
        />
      </div>
    );
  }

  const members = membersQuery.data?.items ?? [];
  const discoveredRoles: DiscoveredRole[] = Array.from(
    new Map(
      members.map((m) => [m.role_id, { role_id: m.role_id, role_name: m.role_name }]),
    ).values(),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team & Access Control"
        description="Invite new users by email, add existing StockPilot users to roles, and manage active memberships."
        actions={
          <>
            <Button variant="outline" onClick={() => setAddOpen(true)}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add existing user
            </Button>
            <Button onClick={() => setInviteOpen(true)}>
              <MailPlus className="h-4 w-4" aria-hidden="true" />
              Invite new user
            </Button>
          </>
        }
      />

      <TeamTabs />

      {membersQuery.isLoading ? (
        <TableSkeleton rows={5} columns={5} />
      ) : membersQuery.isError ? (
        <ErrorState error={membersQuery.error} onRetry={() => void membersQuery.refetch()} />
      ) : members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No members found"
          description="Add existing StockPilot users to grant them access to this organization."
          action={
            <Button onClick={() => setAddOpen(true)}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add member
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TableContainer label="Organization members" className="border-0 rounded-none shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Role UUID</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => {
                  const isCurrentUser = member.user_id === user?.id;
                  return (
                    <TableRow key={member.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{member.full_name}</span>
                          {isCurrentUser && (
                            <Badge variant="indigo" className="text-[10px]">
                              You
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">{member.email}</TableCell>
                      <TableCell>
                        <Badge variant="default">{member.role_name}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="inline-flex items-center gap-1.5">
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                            {shortId(member.role_id)}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyRoleId(member.role_id)}
                            aria-label={`Copy role UUID for ${member.role_name}`}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            {copiedRoleId === member.role_id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <ActiveStatusBadge isActive={member.is_active} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isCurrentUser && member.is_active}
                          title={
                            isCurrentUser && member.is_active
                              ? "You cannot deactivate your own membership"
                              : undefined
                          }
                          onClick={() => setToggleTarget(member)}
                        >
                          <Power
                            className={`h-3.5 w-3.5 ${
                              member.is_active ? "text-slate-500" : "text-emerald-600"
                            }`}
                            aria-hidden="true"
                          />
                          {member.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          {membersQuery.data && (
            <Pagination
              total={membersQuery.data.total}
              limit={membersQuery.data.limit}
              offset={membersQuery.data.offset}
              onPageChange={setOffset}
            />
          )}
        </Card>
      )}

      <AddMemberModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        discoveredRoles={discoveredRoles}
      />

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => {
          if (toggleTarget) toggleStatusMutation.mutate(toggleTarget);
        }}
        isLoading={toggleStatusMutation.isPending}
        variant={toggleTarget?.is_active ? "destructive" : "primary"}
        title={toggleTarget?.is_active ? "Deactivate member?" : "Activate member?"}
        description={
          toggleTarget?.is_active
            ? "Deactivating revokes all active sessions for this user in the organization. The last active Owner cannot be deactivated."
            : "Reactivating allows this user to sign in to this organization again."
        }
        confirmLabel={toggleTarget?.is_active ? "Deactivate" : "Activate"}
        details={
          toggleTarget && (
            <div>
              <p className="font-medium text-slate-900">{toggleTarget.full_name}</p>
              <p className="text-xs text-slate-500">
                {toggleTarget.email} • Role: {toggleTarget.role_name}
              </p>
            </div>
          )
        }
      />
    </div>
  );
}
