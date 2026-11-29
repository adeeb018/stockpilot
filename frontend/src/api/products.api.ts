import { apiClient } from "./axios";
import type {
  PaginatedResponse,
  ProductCreate,
  ProductResponse,
  ProductUpdate,
} from "@/types/api";

export interface ProductListParams {
  limit?: number;
  offset?: number;
  search?: string;
  is_active?: boolean;
}

export const productsApi = {
  list: async (params: ProductListParams = {}): Promise<PaginatedResponse<ProductResponse>> => {
    const { data } = await apiClient.get<PaginatedResponse<ProductResponse>>("/products", {
      params: {
        limit: params.limit ?? 20,
        offset: params.offset ?? 0,
        ...(params.search ? { search: params.search } : {}),
        ...(params.is_active !== undefined ? { is_active: params.is_active } : {}),
      },
    });
    return data;
  },

  get: async (productId: string): Promise<ProductResponse> => {
    const { data } = await apiClient.get<ProductResponse>(`/products/${productId}`);
    return data;
  },

  create: async (payload: ProductCreate): Promise<ProductResponse> => {
    const { data } = await apiClient.post<ProductResponse>("/products", payload);
    return data;
  },

  update: async (productId: string, payload: ProductUpdate): Promise<ProductResponse> => {
    const { data } = await apiClient.patch<ProductResponse>(`/products/${productId}`, payload);
    return data;
  },
};

