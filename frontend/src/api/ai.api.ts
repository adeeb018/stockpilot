import { apiClient } from "./axios";
import type {
  ChatRequest,
  ChatResponse,
  ConversationCreate,
  ConversationListResponse,
  ConversationResponse,
  MessageCreate,
  MessageListResponse,
  MessageResponse,
} from "@/types/api";

export interface ConversationListParams {
  limit?: number;
  offset?: number;
}

export interface MessageListParams {
  limit?: number;
  offset?: number;
}

export const aiApi = {
  createConversation: async (
    payload: ConversationCreate = {},
  ): Promise<ConversationResponse> => {
    const { data } = await apiClient.post<ConversationResponse>("/ai/conversations", payload);
    return data;
  },

  listConversations: async (
    params: ConversationListParams = {},
  ): Promise<ConversationListResponse> => {
    const { data } = await apiClient.get<ConversationListResponse>("/ai/conversations", {
      params: {
        limit: params.limit ?? 20,
        offset: params.offset ?? 0,
      },
    });
    return data;
  },

  getConversation: async (conversationId: string): Promise<ConversationResponse> => {
    const { data } = await apiClient.get<ConversationResponse>(
      `/ai/conversations/${conversationId}`,
    );
    return data;
  },

  listMessages: async (
    conversationId: string,
    params: MessageListParams = {},
  ): Promise<MessageListResponse> => {
    const { data } = await apiClient.get<MessageListResponse>(
      `/ai/conversations/${conversationId}/messages`,
      {
        params: {
          limit: params.limit ?? 50,
          offset: params.offset ?? 0,
        },
      },
    );
    return data;
  },

  addUserMessage: async (
    conversationId: string,
    payload: MessageCreate,
  ): Promise<MessageResponse> => {
    const { data } = await apiClient.post<MessageResponse>(
      `/ai/conversations/${conversationId}/messages`,
      payload,
    );
    return data;
  },

  chat: async (conversationId: string, payload: ChatRequest): Promise<ChatResponse> => {
    const { data } = await apiClient.post<ChatResponse>(
      `/ai/conversations/${conversationId}/chat`,
      payload,
      {
        timeout: 60000,
      },
    );
    return data;
  },
};
