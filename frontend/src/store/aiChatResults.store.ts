import { create } from "zustand";
import type { ChatResponse } from "@/types/api";

interface AIChatResultsState {
  toolDataByMessageId: Record<string, NonNullable<ChatResponse["data"]>>;
  setMessageToolData: (
    messageId: string,
    data: NonNullable<ChatResponse["data"]>,
  ) => void;
  clearMessageToolData: (messageId: string) => void;
}

/**
 * Associates structured tool outputs strictly with the specific assistant message ID
 * that produced them, preventing stale results from leaking across turns.
 */
export const useAIChatResultsStore = create<AIChatResultsState>((set) => ({
  toolDataByMessageId: {},

  setMessageToolData: (messageId, data) =>
    set((state) => ({
      toolDataByMessageId: {
        ...state.toolDataByMessageId,
        [messageId]: data,
      },
    })),

  clearMessageToolData: (messageId) =>
    set((state) => {
      const next = { ...state.toolDataByMessageId };
      delete next[messageId];
      return { toolDataByMessageId: next };
    }),
}));
