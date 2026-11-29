import { useEffect } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { ordersApi } from "@/api/orders.api";
import { queryKeys } from "@/hooks/queryKeys";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { ProductResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";
import { formatCurrency, toNumber } from "@/utils/format";

const createOrderSchema = z.object({
  order_number: z
    .string()
    .trim()
    .min(1, "Order number is required")
    .max(50, "Max 50 characters"),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid("Select a product"),
        quantity: z.coerce
          .number({ invalid_type_error: "Enter a whole number" })
          .int("Must be a whole integer")
          .min(1, "Minimum quantity is 1"),
      }),
    )
    .min(1, "Add at least one order item"),
});

type CreateOrderFormValues = z.infer<typeof createOrderSchema>;

interface CreateOrderModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductResponse[];
  onCreated?: (orderId: string) => void;
}

export function CreateOrderModal({
  open,
  onClose,
  products,
  onCreated,
}: CreateOrderModalProps) {
  const queryClient = useQueryClient();
  const activeProducts = products.filter((p) => p.is_active);
  const productMap = new Map(activeProducts.map((p) => [p.id, p]));

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CreateOrderFormValues>({
    resolver: zodResolver(createOrderSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      order_number: "",
      items: [{ product_id: "", quantity: 1 }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  useEffect(() => {
    if (!open) return;
    const defaultNumber = `ORD-${Date.now().toString().slice(-6)}`;
    reset({
      order_number: defaultNumber,
      items: [{ product_id: activeProducts[0]?.id ?? "", quantity: 1 }],
    });
  }, [open, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  const watchedItems = watch("items");
  const estimatedTotal = watchedItems.reduce((sum, item) => {
    const product = productMap.get(item.product_id);
    const qty = Number(item.quantity) || 0;
    return sum + toNumber(product?.unit_price) * qty;
  }, 0);

  const mutation = useMutation({
    mutationFn: (values: CreateOrderFormValues) => ordersApi.create(values),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success("Order created", `${created.order_number} saved as DRAFT`);
      onClose();
      onCreated?.(created.id);
    },
    onError: (err) => {
      toast.error("Failed to create order", parseApiError(err).message);
    },
  });

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Create order"
      description="Orders start in DRAFT status using current catalog unit prices."
      maxWidthClass="max-w-2xl"
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
        className="space-y-4"
      >
        <FormField
          id="order-number"
          label="Order number"
          required
          hint="Unique identifier within your organization (1–50 chars)."
          error={errors.order_number?.message}
        >
          <Input
            id="order-number"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            error={Boolean(errors.order_number)}
            {...register("order_number")}
          />
        </FormField>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">Order items</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                append({ product_id: activeProducts[0]?.id ?? "", quantity: 1 })
              }
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add item
            </Button>
          </div>

          {activeProducts.length === 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              No active products found. Create an active product before creating an order.
            </p>
          ) : (
            <div className="space-y-2">
              {fields.map((field, index) => {
                const itemErrors = errors.items?.[index];
                const selectedProd = productMap.get(watchedItems[index]?.product_id ?? "");
                const qty = Number(watchedItems[index]?.quantity) || 0;
                const lineEstimate = toNumber(selectedProd?.unit_price) * qty;

                return (
                  <div
                    key={field.id}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12 sm:items-start"
                  >
                    <div className="sm:col-span-6 space-y-1">
                      <label
                        htmlFor={`order-item-product-${index}`}
                        className="text-[11px] font-medium text-slate-600"
                      >
                        Product
                      </label>
                      <Select
                        id={`order-item-product-${index}`}
                        error={Boolean(itemErrors?.product_id)}
                        {...register(`items.${index}.product_id`)}
                      >
                        <option value="">Select product…</option>
                        {activeProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku}) — {formatCurrency(p.unit_price)}
                          </option>
                        ))}
                      </Select>
                      {itemErrors?.product_id && (
                        <p className="text-xs text-rose-600">{itemErrors.product_id.message}</p>
                      )}
                    </div>

                    <div className="sm:col-span-3 space-y-1">
                      <label
                        htmlFor={`order-item-qty-${index}`}
                        className="text-[11px] font-medium text-slate-600"
                      >
                        Quantity
                      </label>
                      <Input
                        id={`order-item-qty-${index}`}
                        type="number"
                        min="1"
                        step="1"
                        error={Boolean(itemErrors?.quantity)}
                        {...register(`items.${index}.quantity`)}
                      />
                      {itemErrors?.quantity && (
                        <p className="text-xs text-rose-600">{itemErrors.quantity.message}</p>
                      )}
                    </div>

                    <div className="sm:col-span-2 flex flex-col justify-center sm:pt-5 sm:text-right">
                      <span className="text-[11px] text-slate-500 sm:hidden">Line Est.</span>
                      <span className="text-xs font-semibold tabular-nums text-slate-800">
                        {formatCurrency(lineEstimate)}
                      </span>
                    </div>

                    <div className="sm:col-span-1 flex justify-end sm:pt-5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={fields.length <= 1}
                        aria-label={`Remove line item ${index + 1}`}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-4 w-4 text-slate-400 hover:text-rose-600" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {errors.items?.message && (
            <p className="text-xs font-medium text-rose-600">{errors.items.message}</p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <div className="text-xs text-slate-600">
            Estimated total:{" "}
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              {formatCurrency(estimatedTotal)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={mutation.isPending}
              disabled={activeProducts.length === 0}
            >
              Create draft order
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

