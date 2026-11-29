import { apiClient } from "./axios";
import type {
  OrderCreate,
  OrderFulfillmentResponse,
  OrderListResponse,
  OrderResponse,
} from "@/types/api";

export interface OrderListParams {
  limit?: number;
  offset?: number;
  status?: string;
  search?: string;
}

export const ordersApi = {
  list: async (params: OrderListParams = {}): Promise<OrderListResponse> => {
    const { data } = await apiClient.get<OrderListResponse>("/orders", {
      params: {
        limit: params.limit ?? 20,
        offset: params.offset ?? 0,
        ...(params.status ? { status: params.status } : {}),
        ...(params.search ? { search: params.search } : {}),
      },
    });
    return data;
  },

  get: async (orderId: string): Promise<OrderResponse> => {
    const { data } = await apiClient.get<OrderResponse>(`/orders/${orderId}`);
    return data;
  },

  create: async (payload: OrderCreate): Promise<OrderResponse> => {
    const { data } = await apiClient.post<OrderResponse>("/orders", payload);
    return data;
  },

  confirm: async (orderId: string): Promise<OrderFulfillmentResponse> => {
    const { data } = await apiClient.post<OrderFulfillmentResponse>(
      `/orders/${orderId}/confirm`,
    );
    return data;
  },

  cancel: async (orderId: string): Promise<OrderFulfillmentResponse> => {
    const { data } = await apiClient.post<OrderFulfillmentResponse>(
      `/orders/${orderId}/cancel`,
    );
    return data;
  },

  fulfill: async (orderId: string): Promise<OrderFulfillmentResponse> => {
    const { data } = await apiClient.post<OrderFulfillmentResponse>(
      `/orders/${orderId}/fulfill`,
    );
    return data;
  },
};

