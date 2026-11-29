import { apiClient } from "./axios";
import type {
  PaginatedResponse,
  WarehouseCreate,
  WarehouseResponse,
  WarehouseUpdate,
} from "@/types/api";

export interface WarehouseListParams {
  limit?: number;
  offset?: number;
  search?: string;
  is_active?: boolean;
}

export const warehousesApi = {
  list: async (
    params: WarehouseListParams = {},
  ): Promise<PaginatedResponse<WarehouseResponse>> => {
    const { data } = await apiClient.get<PaginatedResponse<WarehouseResponse>>("/warehouses", {
      params: {
        limit: params.limit ?? 50,
        offset: params.offset ?? 0,
        ...(params.search ? { search: params.search } : {}),
        ...(params.is_active !== undefined ? { is_active: params.is_active } : {}),
      },
    });
    return data;
  },

  get: async (warehouseId: string): Promise<WarehouseResponse> => {
    const { data } = await apiClient.get<WarehouseResponse>(`/warehouses/${warehouseId}`);
    return data;
  },

  create: async (payload: WarehouseCreate): Promise<WarehouseResponse> => {
    const { data } = await apiClient.post<WarehouseResponse>("/warehouses", payload);
    return data;
  },

  update: async (warehouseId: string, payload: WarehouseUpdate): Promise<WarehouseResponse> => {
    const { data } = await apiClient.patch<WarehouseResponse>(
      `/warehouses/${warehouseId}`,
      payload,
    );
    return data;
  },
};

