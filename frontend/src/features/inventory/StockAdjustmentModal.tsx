import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { inventoryApi } from "@/api/inventory.api";
import { queryKeys } from "@/hooks/queryKeys";
import { ConfirmDialog, ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { ProductResponse, WarehouseResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";

const adjustmentSchema = z.object({
  product_id: z.string().uuid("Select a product"),
  warehouse_id: z.string().uuid("Select a warehouse"),
  quantity_delta: z.coerce
    .number({ invalid_type_error: "Enter a whole number" })
    .int("Quantity delta must be a whole integer")
    .refine((n) => n !== 0, "Quantity delta cannot be zero"),
});

type AdjustmentFormValues = z.infer<typeof adjustmentSchema>;

interface StockAdjustmentModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductResponse[];
  warehouses: WarehouseResponse[];
  defaultProductId?: string;
  defaultWarehouseId?: string;
}

export function StockAdjustmentModal({
  open,
  onClose,
  products,
  warehouses,
  defaultProductId = "",
  defaultWarehouseId = "",
}: StockAdjustmentModalProps) {
  const queryClient = useQueryClient();
  const [pendingSubmit, setPendingSubmit] = useState<AdjustmentFormValues | null>(null);

  const activeProducts = products.filter((p) => p.is_active);
  const activeWarehouses = warehouses.filter((w) => w.is_active);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      product_id: defaultProductId,
      warehouse_id: defaultWarehouseId,
      quantity_delta: 1,
    },
  });

  useEffect(() => {
    if (!open) {
      setPendingSubmit(null);
      return;
    }
    reset({
      product_id: defaultProductId || activeProducts[0]?.id || "",
      warehouse_id: defaultWarehouseId || activeWarehouses[0]?.id || "",
      quantity_delta: 1,
    });
  }, [open, defaultProductId, defaultWarehouseId, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutation = useMutation({
    mutationFn: (values: AdjustmentFormValues) => inventoryApi.adjustStock(values),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      const delta = result.movement.quantity_delta;
      toast.success(
        "Stock adjusted",
        `New on-hand: ${result.balance.quantity_on_hand} (${delta > 0 ? `+${delta}` : delta})`,
      );
      setPendingSubmit(null);
      onClose();
    },
    onError: (err) => {
      toast.error("Stock adjustment failed", parseApiError(err).message);
      setPendingSubmit(null);
    },
  });

  const selectedProduct = activeProducts.find((p) => p.id === pendingSubmit?.product_id);
  const selectedWarehouse = activeWarehouses.find((w) => w.id === pendingSubmit?.warehouse_id);

  return (
    <>
      <ModalDialog
        open={open}
        onClose={onClose}
        title="Adjust stock"
        description="Atomically increase or decrease on-hand stock and record a ledger movement."
      >
        <form
          onSubmit={handleSubmit((values) => setPendingSubmit(values))}
          noValidate
          className="space-y-4"
        >
          <FormField
            id="adj-product"
            label="Active product"
            required
            error={errors.product_id?.message}
          >
            <Select id="adj-product" error={Boolean(errors.product_id)} {...register("product_id")}>
              <option value="">Select product…</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="adj-warehouse"
            label="Active warehouse"
            required
            error={errors.warehouse_id?.message}
          >
            <Select
              id="adj-warehouse"
              error={Boolean(errors.warehouse_id)}
              {...register("warehouse_id")}
            >
              <option value="">Select warehouse…</option>
              {activeWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="adj-delta"
            label="Quantity delta"
            required
            hint="Use a positive integer to add stock, or negative integer to remove unreserved stock."
            error={errors.quantity_delta?.message}
          >
            <Input
              id="adj-delta"
              type="number"
              step="1"
              error={Boolean(errors.quantity_delta)}
              {...register("quantity_delta")}
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Review adjustment</Button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(pendingSubmit)}
        onClose={() => setPendingSubmit(null)}
        onConfirm={() => {
          if (pendingSubmit) mutation.mutate(pendingSubmit);
        }}
        isLoading={mutation.isPending}
        variant={pendingSubmit && pendingSubmit.quantity_delta < 0 ? "destructive" : "primary"}
        title="Confirm stock adjustment"
        description="This immediately updates inventory_balances and writes an immutable ADJUSTMENT entry to the ledger."
        confirmLabel="Apply adjustment"
        details={
          pendingSubmit && (
            <dl className="space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Product:</dt>
                <dd className="font-medium text-slate-900">
                  {selectedProduct ? `${selectedProduct.name} (${selectedProduct.sku})` : pendingSubmit.product_id}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Warehouse:</dt>
                <dd className="font-medium text-slate-900">
                  {selectedWarehouse ? `${selectedWarehouse.name} (${selectedWarehouse.code})` : pendingSubmit.warehouse_id}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Quantity delta:</dt>
                <dd className="font-semibold text-slate-900">
                  {pendingSubmit.quantity_delta > 0
                    ? `+${pendingSubmit.quantity_delta}`
                    : pendingSubmit.quantity_delta}
                </dd>
              </div>
            </dl>
          )
        }
      />
    </>
  );
}

