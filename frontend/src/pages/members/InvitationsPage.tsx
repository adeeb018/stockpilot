import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Ban,
  Check,
  Copy,
  Info,
  Mail,
  MailPlus,
  RefreshCw,
} from "lucide-react";
import { organizationsApi } from "@/api/organizations.api";
import { useAuthStore } from "@/store/auth.store";
import { useInvitationHistoryStore } from "@/store/invitationHistory.store";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { PermissionNotice } from "@/components/common/ErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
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
import { InviteMemberModal } from "@/features/members/InviteMemberModal";
import { TeamTabs } from "@/features/members/TeamTabs";
import { parseApiError } from "@/utils/errors";
import { formatDateTime, shortId } from "@/utils/format";

const invitationIdSchema = z.object({
  invitation_id: z.string().trim().uuid("Enter a valid invitation UUID"),
});

type InvitationIdValues = z.infer<typeof invitationIdSchema>;

export function InvitationsPage() {
  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageMembers = hasPermission("member.manage");

  const sessionInvitations = useInvitationHistoryStore((s) => s.items);
  const upsertInvitation = useInvitationHistoryStore((s) => s.upsertInvitation);
  const markRevoked = useInvitationHistoryStore((s) => s.markRevoked);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const orgInvitations = sessionInvitations.filter(
    (inv) => inv.organization_id === user?.organization_id,
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InvitationIdValues>({
    resolver: zodResolver(invitationIdSchema),
    mode: "onTouched",
  });

  const resendMutation = useMutation({
    mutationFn: (invitationId: string) => organizationsApi.resendInvitation(invitationId),
    onSuccess: (res) => {
      const existing = orgInvitations.find((inv) => inv.id === res.id);
      if (existing && user?.organization_id) {
        const nextExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        upsertInvitation({
          ...existing,
          expires_at: nextExpiry,
          status: "PENDING",
        });
      }
      toast.success("Invitation resent", `${res.email}: ${res.message}`);
    },
    onError: (err) => {
      toast.error("Resend failed", parseApiError(err).message);
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (invitationId: string) => organizationsApi.revokeInvitation(invitationId),
    onSuccess: (res) => {
      markRevoked(res.id);
      toast.success("Invitation revoked", `${res.email}: ${res.message}`);
      setRevokeTargetId(null);
      reset();
    },
    onError: (err) => {
      toast.error("Revoke failed", parseApiError(err).message);
      setRevokeTargetId(null);
    },
  });

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.info("Invitation UUID", id);
    }
  };

  const nowMs = Date.now();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team & Access Control"
        description="Invite new users by email with role-scoped access, or resend and revoke pending invitations."
        actions={
          canManageMembers && (
            <Button onClick={() => setInviteOpen(true)}>
              <MailPlus className="h-4 w-4" aria-hidden="true" />
              Invite new user
            </Button>
          )
        }
      />

      <TeamTabs />

      {!canManageMembers ? (
        <PermissionNotice
          permission="member.manage"
          feature="Organization Invitations"
        />
      ) : (
        <>
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
            <div className="leading-relaxed">
              <p className="font-semibold">Invitation Email &amp; Tracking Scope</p>
              <p className="mt-0.5 text-indigo-900">
                Sending an invitation triggers a 24-hour onboarding email via Resend pointing to{" "}
                <code className="font-mono">/accept-invitation</code>. Because the backend does not
                currently expose a <code className="font-mono">GET /organizations/members/invitations</code>{" "}
                list endpoint, invitations sent in this browser session are tracked below and you
                can resend or revoke any invitation UUID directly.
              </p>
            </div>
          </div>

          {/* Direct Resend / Revoke by Invitation UUID */}
          <Card>
            <CardHeader>
              <CardTitle>Manage Invitation by ID</CardTitle>
              <CardDescription>
                Resend or revoke an existing pending invitation using its UUID.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => e.preventDefault()}
                noValidate
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <FormField
                  id="inv-uuid-input"
                  label="Invitation UUID"
                  required
                  error={errors.invitation_id?.message}
                  className="flex-1 max-w-md"
                >
                  <Input
                    id="inv-uuid-input"
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    error={Boolean(errors.invitation_id)}
                    {...register("invitation_id")}
                  />
                </FormField>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    isLoading={resendMutation.isPending}
                    onClick={handleSubmit((values) => resendMutation.mutate(values.invitation_id))}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Resend
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleSubmit((values) => setRevokeTargetId(values.invitation_id))}
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoke
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Session Invitations Table */}
          {orgInvitations.length === 0 ? (
            <EmptyState
              icon={Mail}
              title="No invitations sent in this session"
              description="Send an email invitation to onboard a new user directly into a custom organization role."
              action={
                <Button onClick={() => setInviteOpen(true)}>
                  <MailPlus className="h-4 w-4" aria-hidden="true" />
                  Invite new user
                </Button>
              }
            />
          ) : (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Session Invitations ({orgInvitations.length})</CardTitle>
              </CardHeader>
              <TableContainer label="Session invitations" className="border-0 rounded-none shadow-none">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Invitation ID</TableHead>
                      <TableHead>Expires At</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orgInvitations.map((inv) => {
                      const isExpired =
                        inv.status === "PENDING" && new Date(inv.expires_at).getTime() <= nowMs;
                      const displayStatus =
                        inv.status === "REVOKED"
                          ? "REVOKED"
                          : isExpired
                            ? "EXPIRED"
                            : "PENDING";

                      return (
                        <TableRow key={inv.id}>
                          <TableCell className="font-medium text-slate-900">{inv.email}</TableCell>
                          <TableCell>
                            <Badge variant="default">{inv.role_name}</Badge>
                          </TableCell>
                          <TableCell>
                            <div className="inline-flex items-center gap-1.5">
                              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                                {shortId(inv.id)}
                              </code>
                              <button
                                type="button"
                                onClick={() => void handleCopyId(inv.id)}
                                aria-label="Copy invitation UUID"
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                {copiedId === inv.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {formatDateTime(inv.expires_at)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                displayStatus === "PENDING"
                                  ? "indigo"
                                  : displayStatus === "EXPIRED"
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {displayStatus}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            {inv.status === "PENDING" ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  isLoading={
                                    resendMutation.isPending &&
                                    resendMutation.variables === inv.id
                                  }
                                  onClick={() => resendMutation.mutate(inv.id)}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Resend
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                  onClick={() => setRevokeTargetId(inv.id)}
                                >
                                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                  Revoke
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          )}
        </>
      )}

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />

      <ConfirmDialog
        open={Boolean(revokeTargetId)}
        onClose={() => setRevokeTargetId(null)}
        onConfirm={() => {
          if (revokeTargetId) revokeMutation.mutate(revokeTargetId);
        }}
        isLoading={revokeMutation.isPending}
        variant="destructive"
        title="Revoke invitation?"
        description="The invitation token will be permanently invalidated and can no longer be accepted or resent."
        confirmLabel="Revoke invitation"
        details={
          revokeTargetId && (
            <code className="font-mono text-xs text-slate-700 break-all">{revokeTargetId}</code>
          )
        }
      />
    </div>
  );
}
