import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { warehousesApi } from "@/api/warehouses.api";
import { queryKeys } from "@/hooks/queryKeys";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { WarehouseResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";

const warehouseSchema = z.object({
  name: z.string().trim().min(1, "Warehouse name is required").max(150, "Max 150 characters"),
  code: z.string().trim().min(1, "Warehouse code is required").max(50, "Max 50 characters"),
  address: z.string().trim().optional(),
});

type WarehouseFormValues = z.infer<typeof warehouseSchema>;

interface WarehouseFormModalProps {
  open: boolean;
  onClose: () => void;
  warehouse?: WarehouseResponse | null;
}

export function WarehouseFormModal({ open, onClose, warehouse }: WarehouseFormModalProps) {
  const isEdit = Boolean(warehouse);
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<WarehouseFormValues>({
    resolver: zodResolver(warehouseSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      name: "",
      code: "",
      address: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (warehouse) {
      reset({
        name: warehouse.name,
        code: warehouse.code,
        address: warehouse.address ?? "",
      });
    } else {
      reset({ name: "", code: "", address: "" });
    }
  }, [open, reset, warehouse]);

  const mutation = useMutation({
    mutationFn: async (values: WarehouseFormValues) => {
      if (warehouse) {
        return warehousesApi.update(warehouse.id, {
          name: values.name,
          address: values.address ? values.address : null,
        });
      }
      return warehousesApi.create({
        name: values.name,
        code: values.code,
        address: values.address ? values.address : null,
      });
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.warehouses.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        isEdit ? "Warehouse updated" : "Warehouse created",
        `${saved.name} (${saved.code})`,
      );
      onClose();
    },
    onError: (err) => {
      toast.error(
        isEdit ? "Failed to update warehouse" : "Failed to create warehouse",
        parseApiError(err).message,
      );
    },
  });

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit warehouse" : "Create warehouse"}
      description={
        isEdit
          ? "Update facility name or address. Warehouse code is immutable."
          : "Register a physical storage facility in your organization."
      }
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
        className="space-y-4"
      >
        <FormField
          id="warehouse-code"
          label="Warehouse code"
          required={!isEdit}
          hint="Unique identifier within your organization (e.g., WH-NYC-01)."
          error={errors.code?.message}
        >
          <Input
            id="warehouse-code"
            disabled={isEdit}
            placeholder="WH-EAST-01"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            error={Boolean(errors.code)}
            {...register("code")}
          />
        </FormField>

        <FormField
          id="warehouse-name"
          label="Warehouse name"
          required
          error={errors.name?.message}
        >
          <Input
            id="warehouse-name"
            placeholder="Newark Fulfillment Center"
            error={Boolean(errors.name)}
            {...register("name")}
          />
        </FormField>

        <FormField
          id="warehouse-address"
          label="Address"
          error={errors.address?.message}
        >
          <Textarea
            id="warehouse-address"
            autoComplete="street-address"
            placeholder="Optional street address, city, postal code"
            {...register("address")}
          />
        </FormField>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={mutation.isPending}>
            {isEdit ? "Save changes" : "Create warehouse"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

