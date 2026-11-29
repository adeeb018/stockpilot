import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { MovementType, OrderStatus, ReservationStatus } from "@/types/api";

export function ActiveStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <Badge variant={isActive ? "success" : "default"}>
      <span
        className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-slate-400"}`}
        aria-hidden="true"
      />
      {isActive ? "Active" : "Inactive"}
    </Badge>
  );
}

const ORDER_STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  DRAFT: "default",
  CONFIRMED: "indigo",
  FULFILLED: "success",
  CANCELLED: "danger",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge variant={ORDER_STATUS_VARIANT[status] ?? "default"}>{status}</Badge>;
}

const RESERVATION_STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  ACTIVE: "indigo",
  RELEASED: "default",
  FULFILLED: "success",
  EXPIRED: "warning",
};

export function ReservationStatusBadge({ status }: { status: ReservationStatus }) {
  return <Badge variant={RESERVATION_STATUS_VARIANT[status] ?? "default"}>{status}</Badge>;
}

const MOVEMENT_TYPE_VARIANT: Record<string, BadgeProps["variant"]> = {
  RECEIPT: "success",
  ADJUSTMENT: "indigo",
  FULFILLMENT: "info",
  TRANSFER_IN: "success",
  TRANSFER_OUT: "warning",
  REVERSAL: "danger",
};

export function MovementTypeBadge({ type }: { type: MovementType }) {
  return (
    <Badge variant={MOVEMENT_TYPE_VARIANT[type] ?? "default"}>
      {type.replaceAll("_", " ")}
    </Badge>
  );
}

