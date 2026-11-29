import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { organizationsApi } from "@/api/organizations.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { RoleFormModal } from "@/features/members/RoleFormModal";
import { parseApiError } from "@/utils/errors";

const addMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  role_id: z.string().trim().uuid("Select a valid role"),
});

type AddMemberFormValues = z.infer<typeof addMemberSchema>;

export interface DiscoveredRole {
  role_id: string;
  role_name: string;
  description?: string | null;
  permissionCount?: number;
}

interface AddMemberModalProps {
  open: boolean;
  onClose: () => void;
  discoveredRoles: DiscoveredRole[];
}

export function AddMemberModal({
  open,
  onClose,
  discoveredRoles,
}: AddMemberModalProps) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageRoles = hasPermission("role.manage");
  const isOwner = user?.role === "Owner";

  const [createRoleOpen, setCreateRoleOpen] = useState(false);

  const rolesQuery = useQuery({
    queryKey: queryKeys.organizations.roles,
    queryFn: organizationsApi.listRoles,
    enabled: open && canManageRoles,
    retry: false,
  });

  const availableRoles: DiscoveredRole[] = rolesQuery.data
    ? rolesQuery.data.items.map((r) => ({
        role_id: r.id,
        role_name: r.name,
        description: r.description,
        permissionCount: r.permission_codes.length,
      }))
    : discoveredRoles;

  const assignableRoles = availableRoles.filter(
    (r) => isOwner || r.role_name.toLowerCase() !== "owner",
  );

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<AddMemberFormValues>({
    resolver: zodResolver(addMemberSchema),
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
    const preferred =
      assignableRoles.find((r) => r.role_name.toLowerCase() !== "owner")?.role_id ??
      assignableRoles[0]?.role_id ??
      "";
    reset({
      email: "",
      role_id: currentRoleId || preferred,
    });
  }, [open, rolesQuery.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutation = useMutation({
    mutationFn: (values: AddMemberFormValues) => organizationsApi.addMember(values),
    onSuccess: (member) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.organizations.all });
      toast.success(
        "Member added",
        `${member.full_name} (${member.email}) joined as ${member.role_name}`,
      );
      onClose();
    },
    onError: (err) => {
      toast.error("Failed to add member", parseApiError(err).message);
    },
  });

  const selectedRole = assignableRoles.find((r) => r.role_id === currentRoleId);

  return (
    <>
      <ModalDialog
        open={open}
        onClose={onClose}
        title="Add user to organization"
        description="Assign an existing active StockPilot user by email to a role in this organization."
      >
        <form
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          noValidate
          className="space-y-4"
        >
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <strong>Note:</strong>{" "}
            <code className="font-mono">POST /api/v1/organizations/members</code> links an existing
            StockPilot user account by email to a selected role. Only an Owner can assign the{" "}
            <strong>Owner</strong> role.
          </div>

          <FormField
            id="member-email"
            label="User email address"
            required
            hint="Must match an active registered StockPilot user."
            error={errors.email?.message}
          >
            <Input
              id="member-email"
              type="email"
              placeholder="teammate@company.com"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              error={Boolean(errors.email)}
              {...register("email")}
            />
          </FormField>

          {assignableRoles.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="member-role-select" className="block text-xs font-medium text-slate-700">
                  Role <span className="text-rose-600" aria-hidden="true">*</span>
                </label>
                {canManageRoles && (
                  <button
                    type="button"
                    onClick={() => setCreateRoleOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    New role
                  </button>
                )}
              </div>
              <Select
                id="member-role-select"
                error={Boolean(errors.role_id)}
                {...register("role_id")}
              >
                <option value="">Select a role…</option>
                {assignableRoles.map((role) => (
                  <option key={role.role_id} value={role.role_id}>
                    {role.role_name}
                    {role.permissionCount !== undefined
                      ? ` (${role.permissionCount} permissions)`
                      : ""}
                  </option>
                ))}
              </Select>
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
              id="member-role-id"
              label="Role UUID"
              required
              error={errors.role_id?.message}
            >
              <Input
                id="member-role-id"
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
              Add member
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
