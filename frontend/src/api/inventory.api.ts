import { apiClient } from "./axios";
import type {
  InventoryAdjustmentCreate,
  InventoryAdjustmentResponse,
  InventoryBalanceResponse,
  InventoryMovementResponse,
  InventoryTransferCreate,
  InventoryTransferResponse,
  ReservationCreate,
  ReservationResponse,
} from "@/types/api";

export interface InventoryBalanceParams {
  warehouse_id?: string;
  product_id?: string;
  limit?: number;
  offset?: number;
}

export interface InventoryMovementParams {
  product_id?: string;
  warehouse_id?: string;
  limit?: number;
  offset?: number;
}

export const inventoryApi = {
  getBalances: async (
    params: InventoryBalanceParams = {},
  ): Promise<InventoryBalanceResponse[]> => {
    const { data } = await apiClient.get<InventoryBalanceResponse[]>("/inventory/balances", {
      params: {
        limit: params.limit ?? 50,
        offset: params.offset ?? 0,
        ...(params.warehouse_id ? { warehouse_id: params.warehouse_id } : {}),
        ...(params.product_id ? { product_id: params.product_id } : {}),
      },
    });
    return data;
  },

  getMovements: async (
    params: InventoryMovementParams = {},
  ): Promise<InventoryMovementResponse[]> => {
    const { data } = await apiClient.get<InventoryMovementResponse[]>("/inventory/movements", {
      params: {
        limit: params.limit ?? 50,
        offset: params.offset ?? 0,
        ...(params.product_id ? { product_id: params.product_id } : {}),
        ...(params.warehouse_id ? { warehouse_id: params.warehouse_id } : {}),
      },
    });
    return data;
  },

  adjustStock: async (
    payload: InventoryAdjustmentCreate,
  ): Promise<InventoryAdjustmentResponse> => {
    const { data } = await apiClient.post<InventoryAdjustmentResponse>(
      "/inventory/adjustments",
      payload,
    );
    return data;
  },

  transferStock: async (
    payload: InventoryTransferCreate,
  ): Promise<InventoryTransferResponse> => {
    const { data } = await apiClient.post<InventoryTransferResponse>(
      "/inventory/transfers",
      payload,
    );
    return data;
  },

  createReservation: async (payload: ReservationCreate): Promise<ReservationResponse> => {
    const { data } = await apiClient.post<ReservationResponse>(
      "/inventory/reservations",
      payload,
    );
    return data;
  },

  releaseReservation: async (reservationId: string): Promise<ReservationResponse> => {
    const { data } = await apiClient.post<ReservationResponse>(
      `/inventory/reservations/${reservationId}/release`,
    );
    return data;
  },
};

