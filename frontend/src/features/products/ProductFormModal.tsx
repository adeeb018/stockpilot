import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { productsApi } from "@/api/products.api";
import { queryKeys } from "@/hooks/queryKeys";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { ProductResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";
import { toNumber } from "@/utils/format";

const productCreateSchema = z.object({
  sku: z.string().trim().min(1, "SKU is required").max(100, "Max 100 characters"),
  name: z.string().trim().min(1, "Product name is required").max(200, "Max 200 characters"),
  description: z.string().trim().optional(),
  category_id: z
    .string()
    .trim()
    .refine((val) => val === "" || z.string().uuid().safeParse(val).success, {
      message: "Must be a valid UUID or left blank",
    }),
  unit_price: z.coerce
    .number({ invalid_type_error: "Enter a valid price" })
    .min(0, "Price must be 0 or greater")
    .refine((n) => Math.round(n * 100) === n * 100 || Number.isFinite(n), "Valid decimal"),
});

type ProductFormValues = z.infer<typeof productCreateSchema>;

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  product?: ProductResponse | null;
}

export function ProductFormModal({ open, onClose, product }: ProductFormModalProps) {
  const isEdit = Boolean(product);
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productCreateSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      sku: "",
      name: "",
      description: "",
      category_id: "",
      unit_price: 0,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (product) {
      reset({
        sku: product.sku,
        name: product.name,
        description: product.description ?? "",
        category_id: product.category_id ?? "",
        unit_price: toNumber(product.unit_price),
      });
    } else {
      reset({
        sku: "",
        name: "",
        description: "",
        category_id: "",
        unit_price: 0,
      });
    }
  }, [open, product, reset]);

  const mutation = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      if (product) {
        return productsApi.update(product.id, {
          name: values.name,
          description: values.description ? values.description : null,
          unit_price: values.unit_price.toFixed(2),
        });
      }
      return productsApi.create({
        sku: values.sku,
        name: values.name,
        description: values.description ? values.description : null,
        category_id: values.category_id ? values.category_id : null,
        unit_price: values.unit_price.toFixed(2),
      });
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        isEdit ? "Product updated" : "Product created",
        `${saved.name} (${saved.sku})`,
      );
      onClose();
    },
    onError: (err) => {
      toast.error(
        isEdit ? "Failed to update product" : "Failed to create product",
        parseApiError(err).message,
      );
    },
  });

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit product" : "Create product"}
      description={
        isEdit
          ? "Update catalog details. SKU and category cannot be changed after creation."
          : "Add a new SKU to your organization's product catalog."
      }
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
        className="space-y-4"
      >
        <FormField
          id="product-sku"
          label="SKU"
          required={!isEdit}
          hint="Unique within your organization (1–100 chars)."
          error={errors.sku?.message}
        >
          <Input
            id="product-sku"
            disabled={isEdit}
            placeholder="SKU-1001"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            error={Boolean(errors.sku)}
            {...register("sku")}
          />
        </FormField>

        <FormField
          id="product-name"
          label="Product name"
          required
          error={errors.name?.message}
        >
          <Input
            id="product-name"
            placeholder="Wireless Barcode Scanner"
            error={Boolean(errors.name)}
            {...register("name")}
          />
        </FormField>

        <FormField
          id="product-price"
          label="Unit price (USD)"
          required
          error={errors.unit_price?.message}
        >
          <Input
            id="product-price"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            error={Boolean(errors.unit_price)}
            {...register("unit_price")}
          />
        </FormField>

        {!isEdit && (
          <FormField
            id="product-category-id"
            label="Category UUID (optional)"
            hint="No category listing endpoint exists on the backend; provide an existing category UUID or leave blank."
            error={errors.category_id?.message}
          >
            <Input
              id="product-category-id"
              placeholder="Optional UUID"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              error={Boolean(errors.category_id)}
              {...register("category_id")}
            />
          </FormField>
        )}

        <FormField
          id="product-description"
          label="Description"
          error={errors.description?.message}
        >
          <Textarea
            id="product-description"
            placeholder="Optional specifications or packaging notes"
            {...register("description")}
          />
        </FormField>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={mutation.isPending}>
            {isEdit ? "Save changes" : "Create product"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

