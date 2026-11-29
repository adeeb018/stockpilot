import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { MailPlus, Plus } from "lucide-react";
import { organizationsApi } from "@/api/organizations.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { useInvitationHistoryStore } from "@/store/invitationHistory.store";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { RoleFormModal } from "@/features/members/RoleFormModal";
import { parseApiError } from "@/utils/errors";
import { formatDateTime } from "@/utils/format";

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  role_id: z.string().trim().uuid("Select a valid non-Owner role"),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

interface InviteMemberModalProps {
  open: boolean;
  onClose: () => void;
}

export function InviteMemberModal({ open, onClose }: InviteMemberModalProps) {
  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const upsertInvitation = useInvitationHistoryStore((s) => s.upsertInvitation);
  const canManageRoles = hasPermission("role.manage");

  const [createRoleOpen, setCreateRoleOpen] = useState(false);

  const rolesQuery = useQuery({
    queryKey: queryKeys.organizations.roles,
    queryFn: organizationsApi.listRoles,
    enabled: open && canManageRoles,
    retry: false,
  });

  const userPermSet = new Set(user?.permissions ?? []);

  // Backend forbids inviting as Owner and forbids assigning permissions the inviter lacks
  const invitableRoles = (rolesQuery.data?.items ?? []).filter((role) => {
    if (role.name.toLowerCase() === "owner") return false;
    return role.permission_codes.every((code) => userPermSet.has(code));
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      email: "",
      role_id: "",
    },
  });

  const currentRoleId = watch("role_id");

  useEffect(() => {
    if (!open) return;
    reset({
      email: "",
      role_id: currentRoleId || invitableRoles[0]?.id || "",
    });
  }, [open, rolesQuery.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutation = useMutation({
    mutationFn: (values: InviteFormValues) => organizationsApi.createInvitation(values),
    onSuccess: (invitation) => {
      if (user?.organization_id) {
        upsertInvitation({
          ...invitation,
          organization_id: user.organization_id,
          status: "PENDING",
        });
      }
      toast.success(
        "Invitation email sent",
        `Invited ${invitation.email} as ${invitation.role_name} (expires ${formatDateTime(invitation.expires_at)})`,
      );
      onClose();
    },
    onError: (err) => {
      toast.error("Failed to send invitation", parseApiError(err).message);
    },
  });

  const selectedRole = invitableRoles.find((r) => r.id === currentRoleId);

  return (
    <>
      <ModalDialog
        open={open}
        onClose={onClose}
        title="Invite new user by email"
        description="Sends a 24-hour email invitation link to register a new StockPilot user inside your organization."
      >
        <form
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          noValidate
          className="space-y-4"
        >
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            Invitations are for <strong>new users</strong> without a StockPilot account. The
            Owner role cannot be assigned via invitations. If the email is already registered on
            StockPilot, use <strong>Add existing user</strong> instead.
          </div>

          <FormField
            id="invite-email"
            label="Invitee email address"
            required
            error={errors.email?.message}
          >
            <Input
              id="invite-email"
              type="email"
              placeholder="new.teammate@company.com"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              error={Boolean(errors.email)}
              {...register("email")}
            />
          </FormField>

          {canManageRoles ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="invite-role-select" className="block text-xs font-medium text-slate-700">
                  Assigned Role <span className="text-rose-600" aria-hidden="true">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setCreateRoleOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Create custom role
                </button>
              </div>

              {invitableRoles.length === 0 && !rolesQuery.isLoading ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  No custom non-Owner roles exist yet. Click{" "}
                  <button
                    type="button"
                    onClick={() => setCreateRoleOpen(true)}
                    className="font-semibold underline"
                  >
                    Create custom role
                  </button>{" "}
                  first (Owner cannot be assigned via invitations).
                </div>
              ) : (
                <Select
                  id="invite-role-select"
                  error={Boolean(errors.role_id)}
                  {...register("role_id")}
                >
                  <option value="">Select a custom role…</option>
                  {invitableRoles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name} ({role.permission_codes.length} permissions)
                    </option>
                  ))}
                </Select>
              )}

              {selectedRole?.description && (
                <p className="text-xs text-slate-500">{selectedRole.description}</p>
              )}
              {errors.role_id && (
                <p className="text-xs font-medium text-rose-600" role="alert">
                  {errors.role_id.message}
                </p>
              )}
            </div>
          ) : (
            <FormField
              id="invite-role-uuid"
              label="Role UUID"
              required
              hint="Paste a custom non-Owner role UUID."
              error={errors.role_id?.message}
            >
              <Input
                id="invite-role-uuid"
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                error={Boolean(errors.role_id)}
                {...register("role_id")}
              />
            </FormField>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" isLoading={mutation.isPending}>
              <MailPlus className="h-4 w-4" aria-hidden="true" />
              Send invitation
            </Button>
          </div>
        </form>
      </ModalDialog>

      <RoleFormModal
        open={createRoleOpen}
        onClose={() => setCreateRoleOpen(false)}
        onCreated={(created) => {
          setValue("role_id", created.id, { shouldValidate: true });
        }}
      />
    </>
  );
}
