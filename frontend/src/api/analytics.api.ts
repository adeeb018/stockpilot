import { apiClient } from "./axios";
import type {
  InventoryMovementSummaryResponse,
  InventoryValuationResponse,
  LowStockItemResponse,
  ProductStockReportResponse,
  WarehouseInventorySummaryResponse,
} from "@/types/api";

export interface LowStockParams {
  threshold?: number;
  limit?: number;
  offset?: number;
}

export const analyticsApi = {
  getLowStock: async (params: LowStockParams = {}): Promise<LowStockItemResponse[]> => {
    const { data } = await apiClient.get<LowStockItemResponse[]>(
      "/inventory/analytics/low-stock",
      {
        params: {
          threshold: params.threshold ?? 10,
          limit: params.limit ?? 50,
          offset: params.offset ?? 0,
        },
      },
    );
    return data;
  },

  getValuation: async (): Promise<InventoryValuationResponse> => {
    const { data } = await apiClient.get<InventoryValuationResponse>(
      "/inventory/analytics/valuation",
    );
    return data;
  },

  getWarehouseSummaries: async (): Promise<WarehouseInventorySummaryResponse[]> => {
    const { data } = await apiClient.get<WarehouseInventorySummaryResponse[]>(
      "/inventory/analytics/warehouses",
    );
    return data;
  },

  getMovementSummary: async (): Promise<InventoryMovementSummaryResponse> => {
    const { data } = await apiClient.get<InventoryMovementSummaryResponse>(
      "/inventory/analytics/movements",
    );
    return data;
  },

  getProductStock: async (productId: string): Promise<ProductStockReportResponse> => {
    const { data } = await apiClient.get<ProductStockReportResponse>(
      `/inventory/analytics/products/${productId}/stock`,
    );
    return data;
  },
};

