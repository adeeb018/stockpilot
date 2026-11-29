import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { organizationsApi } from "@/api/organizations.api";
import { queryKeys } from "@/hooks/queryKeys";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { PermissionResponse, RoleResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";

const roleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(50, "Max 50 characters")
    .refine((val) => val.toLowerCase() !== "owner", {
      message: '"Owner" is a reserved system role name',
    }),
  description: z.string().trim().max(500, "Max 500 characters").optional(),
  permission_codes: z.array(z.string()),
});

type RoleFormValues = z.infer<typeof roleSchema>;

interface RoleFormModalProps {
  open: boolean;
  onClose: () => void;
  role?: RoleResponse | null;
  onCreated?: (role: RoleResponse) => void;
}

function groupPermissions(permissions: PermissionResponse[]): Record<string, PermissionResponse[]> {
  const groups: Record<string, PermissionResponse[]> = {};
  for (const perm of permissions) {
    const prefix = perm.code.split(".")[0] ?? "general";
    const label = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    const list = groups[label] ?? [];
    list.push(perm);
    groups[label] = list;
  }
  return groups;
}

export function RoleFormModal({ open, onClose, role, onCreated }: RoleFormModalProps) {
  const isEdit = Boolean(role);
  const isProtectedOwner = role?.name.toLowerCase() === "owner";
  const queryClient = useQueryClient();

  const permissionsQuery = useQuery({
    queryKey: queryKeys.organizations.permissions,
    queryFn: organizationsApi.listPermissions,
    enabled: open,
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<RoleFormValues>({
    resolver: zodResolver(roleSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      name: "",
      description: "",
      permission_codes: [],
    },
  });

  useEffect(() => {
    if (!open) return;
    if (role) {
      reset({
        name: role.name,
        description: role.description ?? "",
        permission_codes: role.permission_codes,
      });
    } else {
      reset({
        name: "",
        description: "",
        permission_codes: ["product.read", "warehouse.read", "inventory.read", "order.read"],
      });
    }
  }, [open, role, reset]);

  const selectedCodes = watch("permission_codes");

  const groupedPermissions = useMemo(
    () => groupPermissions(permissionsQuery.data ?? []),
    [permissionsQuery.data],
  );

  const togglePermission = (code: string) => {
    const current = new Set(selectedCodes);
    if (current.has(code)) {
      current.delete(code);
    } else {
      current.add(code);
    }
    setValue("permission_codes", Array.from(current).sort(), { shouldDirty: true });
  };

  const toggleGroup = (items: PermissionResponse[]) => {
    const current = new Set(selectedCodes);
    const allSelected = items.every((item) => current.has(item.code));
    for (const item of items) {
      if (allSelected) {
        current.delete(item.code);
      } else {
        current.add(item.code);
      }
    }
    setValue("permission_codes", Array.from(current).sort(), { shouldDirty: true });
  };

  const mutation = useMutation({
    mutationFn: async (values: RoleFormValues) => {
      if (role) {
        return organizationsApi.updateRolePermissions(role.id, {
          permission_codes: values.permission_codes,
        });
      }
      return organizationsApi.createRole({
        name: values.name,
        description: values.description ? values.description : null,
        permission_codes: values.permission_codes,
      });
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.organizations.all });
      toast.success(
        isEdit ? "Role permissions updated" : "Role created",
        `${saved.name} (${saved.permission_codes.length} permissions)`,
      );
      onCreated?.(saved);
      onClose();
    },
    onError: (err) => {
      toast.error(
        isEdit ? "Failed to update permissions" : "Failed to create role",
        parseApiError(err).message,
      );
    },
  });

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit permissions: ${role?.name}` : "Create organization role"}
      description={
        isEdit
          ? "Replace the permission set assigned to this custom role."
          : "Define a custom role and assign StockPilot permissions before adding users to it."
      }
      maxWidthClass="max-w-2xl"
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
        className="space-y-4"
      >
        {isProtectedOwner && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            The system <strong>Owner</strong> role is protected and its permissions cannot be modified.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            id="role-name"
            label="Role name"
            required={!isEdit}
            error={errors.name?.message}
          >
            <Input
              id="role-name"
              disabled={isEdit}
              placeholder="Warehouse Manager"
              error={Boolean(errors.name)}
              {...register("name")}
            />
          </FormField>

          <FormField
            id="role-description"
            label="Description"
            error={errors.description?.message}
          >
            <Input
              id="role-description"
              disabled={isEdit}
              placeholder="Manages stock adjustments & transfers"
              error={Boolean(errors.description)}
              {...register("description")}
            />
          </FormField>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">
              Permissions ({selectedCodes.length} selected)
            </span>
            {permissionsQuery.data && !isProtectedOwner && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setValue(
                      "permission_codes",
                      permissionsQuery.data.map((p) => p.code),
                    )
                  }
                  className="font-medium text-indigo-600 hover:underline"
                >
                  Select all
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setValue("permission_codes", [])}
                  className="font-medium text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {permissionsQuery.isLoading ? (
            <p className="text-xs text-slate-500">Loading available permissions…</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Object.entries(groupedPermissions).map(([groupName, items]) => {
                const allChecked = items.every((i) => selectedCodes.includes(i.code));
                return (
                  <fieldset
                    key={groupName}
                    disabled={isProtectedOwner}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <legend className="px-1 text-xs font-semibold text-slate-800">
                      {groupName}
                    </legend>
                    <div className="mb-2 flex justify-end">
                      <button
                        type="button"
                        disabled={isProtectedOwner}
                        onClick={() => toggleGroup(items)}
                        className="text-[11px] font-medium text-indigo-600 hover:underline disabled:opacity-50"
                      >
                        {allChecked ? "Unselect group" : "Select group"}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {items.map((perm) => {
                        const checked = selectedCodes.includes(perm.code);
                        const checkboxId = `perm-${perm.code}`;
                        return (
                          <label
                            key={perm.code}
                            htmlFor={checkboxId}
                            className="flex items-start gap-2 text-xs cursor-pointer"
                          >
                            <input
                              id={checkboxId}
                              type="checkbox"
                              checked={checked}
                              disabled={isProtectedOwner}
                              onChange={() => togglePermission(perm.code)}
                              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                            />
                            <span className="min-w-0">
                              <span className="block font-mono font-medium text-slate-800">
                                {perm.code}
                              </span>
                              {perm.description && (
                                <span className="block text-[11px] text-slate-500">
                                  {perm.description}
                                </span>
                              )}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          {!isProtectedOwner && (
            <Button type="submit" isLoading={mutation.isPending}>
              {isEdit ? "Save permissions" : "Create role"}
            </Button>
          )}
        </div>
      </form>
    </ModalDialog>
  );
}
