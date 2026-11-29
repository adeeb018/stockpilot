import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { inventoryApi } from "@/api/inventory.api";
import { ordersApi } from "@/api/orders.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useReservationHistoryStore } from "@/store/reservationHistory.store";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { OrderListItemResponse, ProductResponse, WarehouseResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";
import { computeAvailableQuantity } from "@/utils/format";

const reservationSchema = z.object({
  order_id: z.string().uuid("Select a confirmed order"),
  product_id: z.string().uuid("Select a product in the order"),
  warehouse_id: z.string().uuid("Select an active warehouse"),
  quantity: z.coerce
    .number({ invalid_type_error: "Enter a whole number" })
    .int("Quantity must be an integer")
    .min(1, "Minimum quantity is 1"),
});

type ReservationFormValues = z.infer<typeof reservationSchema>;

interface CreateReservationModalProps {
  open: boolean;
  onClose: () => void;
  orders: OrderListItemResponse[];
  products: ProductResponse[];
  warehouses: WarehouseResponse[];
  defaultOrderId?: string;
  defaultProductId?: string;
}

export function CreateReservationModal({
  open,
  onClose,
  orders,
  products,
  warehouses,
  defaultOrderId = "",
  defaultProductId = "",
}: CreateReservationModalProps) {
  const queryClient = useQueryClient();
  const upsertReservation = useReservationHistoryStore((s) => s.upsertReservation);

  const confirmedOrders = orders.filter((o) => o.status === "CONFIRMED");
  const activeWarehouses = warehouses.filter((w) => w.is_active);
  const productMap = new Map(products.map((p) => [p.id, p]));

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ReservationFormValues>({
    resolver: zodResolver(reservationSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      order_id: defaultOrderId,
      product_id: defaultProductId,
      warehouse_id: "",
      quantity: 1,
    },
  });

  const selectedOrderId = watch("order_id");
  const selectedProductId = watch("product_id");
  const selectedWarehouseId = watch("warehouse_id");

  const orderDetailQuery = useQuery({
    queryKey: queryKeys.orders.detail(selectedOrderId),
    queryFn: () => ordersApi.get(selectedOrderId),
    enabled: open && Boolean(selectedOrderId),
  });

  const balancesQuery = useQuery({
    queryKey: queryKeys.inventory.balances({
      product_id: selectedProductId || undefined,
    }),
    queryFn: () =>
      inventoryApi.getBalances({
        product_id: selectedProductId || undefined,
        limit: 100,
      }),
    enabled: open && Boolean(selectedProductId),
  });

  useEffect(() => {
    if (!open) return;
    const initOrderId = defaultOrderId || confirmedOrders[0]?.id || "";
    reset({
      order_id: initOrderId,
      product_id: defaultProductId,
      warehouse_id: activeWarehouses[0]?.id ?? "",
      quantity: 1,
    });
  }, [open, defaultOrderId, defaultProductId, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || !orderDetailQuery.data) return;
    const items = orderDetailQuery.data.items;
    if (items.length > 0 && !items.some((i) => i.product_id === selectedProductId)) {
      const firstItem = items[0];
      if (firstItem) {
        setValue("product_id", firstItem.product_id);
        setValue("quantity", firstItem.quantity);
      }
    }
  }, [open, orderDetailQuery.data, selectedProductId, setValue]);

  const mutation = useMutation({
    mutationFn: (values: ReservationFormValues) => inventoryApi.createReservation(values),
    onSuccess: (reservation) => {
      upsertReservation(reservation);
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      toast.success(
        "Stock reserved",
        `Reserved ${reservation.quantity} units (ID ${reservation.id.slice(0, 8)}…)`,
      );
      onClose();
    },
    onError: (err) => {
      toast.error("Reservation failed", parseApiError(err).message);
    },
  });

  const orderItems = orderDetailQuery.data?.items ?? [];
  const selectedBalance = (balancesQuery.data ?? []).find(
    (b) => b.warehouse_id === selectedWarehouseId && b.product_id === selectedProductId,
  );
  const availableInWarehouse = selectedBalance
    ? computeAvailableQuantity(selectedBalance.quantity_on_hand, selectedBalance.quantity_reserved)
    : 0;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Reserve stock for order"
      description="Locks available inventory for a CONFIRMED order (30-minute default expiration)."
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
        className="space-y-4"
      >
        <FormField
          id="res-order"
          label="Confirmed order"
          required
          error={errors.order_id?.message}
        >
          <Select id="res-order" error={Boolean(errors.order_id)} {...register("order_id")}>
            <option value="">Select confirmed order…</option>
            {confirmedOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          id="res-product"
          label="Order product"
          required
          error={errors.product_id?.message}
        >
          <Select id="res-product" error={Boolean(errors.product_id)} {...register("product_id")}>
            <option value="">Select product from order…</option>
            {orderItems.map((item) => {
              const p = productMap.get(item.product_id);
              return (
                <option key={item.id} value={item.product_id}>
                  {p ? `${p.name} (${p.sku})` : item.product_id} — Ordered qty: {item.quantity}
                </option>
              );
            })}
          </Select>
        </FormField>

        <FormField
          id="res-warehouse"
          label="Source warehouse"
          required
          error={errors.warehouse_id?.message}
        >
          <Select
            id="res-warehouse"
            error={Boolean(errors.warehouse_id)}
            {...register("warehouse_id")}
          >
            <option value="">Select active warehouse…</option>
            {activeWarehouses.map((w) => {
              const bal = (balancesQuery.data ?? []).find((b) => b.warehouse_id === w.id);
              const avail = bal
                ? computeAvailableQuantity(bal.quantity_on_hand, bal.quantity_reserved)
                : 0;
              return (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code}) — Available: {avail}
                </option>
              );
            })}
          </Select>
        </FormField>

        <FormField
          id="res-quantity"
          label="Quantity to reserve"
          required
          hint={
            selectedWarehouseId && selectedProductId
              ? `Currently available in selected warehouse: ${availableInWarehouse}`
              : undefined
          }
          error={errors.quantity?.message}
        >
          <Input
            id="res-quantity"
            type="number"
            min="1"
            step="1"
            error={Boolean(errors.quantity)}
            {...register("quantity")}
          />
        </FormField>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={mutation.isPending}
            disabled={confirmedOrders.length === 0}
          >
            Create reservation
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

