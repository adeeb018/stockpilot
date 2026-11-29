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

const transferSchema = z
  .object({
    product_id: z.string().uuid("Select a product"),
    source_warehouse_id: z.string().uuid("Select source warehouse"),
    destination_warehouse_id: z.string().uuid("Select destination warehouse"),
    quantity: z.coerce
      .number({ invalid_type_error: "Enter a whole number" })
      .int("Quantity must be a whole integer")
      .min(1, "Transfer quantity must be at least 1"),
  })
  .refine((data) => data.source_warehouse_id !== data.destination_warehouse_id, {
    path: ["destination_warehouse_id"],
    message: "Destination warehouse must differ from source warehouse",
  });

type TransferFormValues = z.infer<typeof transferSchema>;

interface StockTransferModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductResponse[];
  warehouses: WarehouseResponse[];
}

export function StockTransferModal({
  open,
  onClose,
  products,
  warehouses,
}: StockTransferModalProps) {
  const queryClient = useQueryClient();
  const [pendingTransfer, setPendingTransfer] = useState<TransferFormValues | null>(null);

  const activeProducts = products.filter((p) => p.is_active);
  const activeWarehouses = warehouses.filter((w) => w.is_active);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TransferFormValues>({
    resolver: zodResolver(transferSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      product_id: "",
      source_warehouse_id: "",
      destination_warehouse_id: "",
      quantity: 1,
    },
  });

  useEffect(() => {
    if (!open) {
      setPendingTransfer(null);
      return;
    }
    reset({
      product_id: activeProducts[0]?.id ?? "",
      source_warehouse_id: activeWarehouses[0]?.id ?? "",
      destination_warehouse_id: activeWarehouses[1]?.id ?? "",
      quantity: 1,
    });
  }, [open, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutation = useMutation({
    mutationFn: (values: TransferFormValues) => inventoryApi.transferStock(values),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        "Transfer completed",
        `Moved ${res.quantity} units (Transfer ${res.transfer_id.slice(0, 8)}…)`,
      );
      setPendingTransfer(null);
      onClose();
    },
    onError: (err) => {
      toast.error("Transfer failed", parseApiError(err).message);
      setPendingTransfer(null);
    },
  });

  const product = activeProducts.find((p) => p.id === pendingTransfer?.product_id);
  const sourceWh = activeWarehouses.find((w) => w.id === pendingTransfer?.source_warehouse_id);
  const destWh = activeWarehouses.find((w) => w.id === pendingTransfer?.destination_warehouse_id);

  return (
    <>
      <ModalDialog
        open={open}
        onClose={onClose}
        title="Transfer inventory"
        description="Atomically move unreserved stock between two active warehouses."
      >
        <form
          onSubmit={handleSubmit((values) => setPendingTransfer(values))}
          noValidate
          className="space-y-4"
        >
          <FormField
            id="tr-product"
            label="Product"
            required
            error={errors.product_id?.message}
          >
            <Select id="tr-product" error={Boolean(errors.product_id)} {...register("product_id")}>
              <option value="">Select product…</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="tr-source"
            label="Source warehouse"
            required
            error={errors.source_warehouse_id?.message}
          >
            <Select
              id="tr-source"
              error={Boolean(errors.source_warehouse_id)}
              {...register("source_warehouse_id")}
            >
              <option value="">Select source warehouse…</option>
              {activeWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="tr-dest"
            label="Destination warehouse"
            required
            error={errors.destination_warehouse_id?.message}
          >
            <Select
              id="tr-dest"
              error={Boolean(errors.destination_warehouse_id)}
              {...register("destination_warehouse_id")}
            >
              <option value="">Select destination warehouse…</option>
              {activeWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            id="tr-qty"
            label="Quantity"
            required
            hint="Only available (on hand minus reserved) stock can be transferred."
            error={errors.quantity?.message}
          >
            <Input
              id="tr-qty"
              type="number"
              min="1"
              step="1"
              error={Boolean(errors.quantity)}
              {...register("quantity")}
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Review transfer</Button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(pendingTransfer)}
        onClose={() => setPendingTransfer(null)}
        onConfirm={() => {
          if (pendingTransfer) mutation.mutate(pendingTransfer);
        }}
        isLoading={mutation.isPending}
        title="Confirm warehouse transfer"
        description="This deducts available stock from the source warehouse, credits the destination warehouse, and writes TRANSFER_OUT / TRANSFER_IN movements in one transaction."
        confirmLabel="Execute transfer"
        details={
          pendingTransfer && (
            <dl className="space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Product:</dt>
                <dd className="font-medium text-slate-900">
                  {product ? `${product.name} (${product.sku})` : pendingTransfer.product_id}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">From:</dt>
                <dd className="font-medium text-slate-900">
                  {sourceWh ? `${sourceWh.name} (${sourceWh.code})` : pendingTransfer.source_warehouse_id}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">To:</dt>
                <dd className="font-medium text-slate-900">
                  {destWh ? `${destWh.name} (${destWh.code})` : pendingTransfer.destination_warehouse_id}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Quantity:</dt>
                <dd className="font-semibold text-indigo-700">{pendingTransfer.quantity}</dd>
              </div>
            </dl>
          )
        }
      />
    </>
  );
}

