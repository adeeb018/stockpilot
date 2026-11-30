import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Bot,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { aiApi } from "@/api/ai.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAIChatResultsStore } from "@/store/aiChatResults.store";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState, PermissionNotice } from "@/components/common/ErrorState";
import { Skeleton } from "@/components/common/LoadingSkeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { LowStockResultCard } from "@/features/ai/LowStockResultCard";
import { NewConversationModal } from "@/features/ai/NewConversationModal";
import type { ChatResponse, MessageResponse } from "@/types/api";
import { cn } from "@/utils/cn";
import { parseApiError } from "@/utils/errors";
import { formatDateTime, shortId } from "@/utils/format";

const STARTER_PROMPTS = [
  "Which products are running low?",
  "Show items with available stock below 5",
  "What products need restocking?",
];

interface ChatTurnError {
  message: string;
  failedPrompt: string;
}

function getExecutionStatusBadge(execStatus: string | null): {
  label: string;
  variant: "success" | "warning" | "indigo" | "default";
} | null {
  if (!execStatus) return null;
  if (execStatus === "success") return { label: "Completed", variant: "success" };
  if (execStatus === "clarification_required") {
    return { label: "Clarification needed", variant: "warning" };
  }
  if (execStatus === "unsupported") return { label: "Unsupported", variant: "default" };
  if (execStatus === "general_question") {
    return { label: "General", variant: "indigo" };
  }
  return { label: execStatus, variant: "default" };
}

function isRenderableLowStockToolData(
  data: ChatResponse["data"] | undefined,
  execStatus: string | null,
): data is NonNullable<ChatResponse["data"]> {
  if (execStatus !== "success" || !data) return false;
  return Array.isArray(data.items) || (data.status === "unsupported_filters" && Boolean(data.message));
}

export function AIAssistantPage() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnalytics = hasPermission("analytics.read");

  const toolDataByMessageId = useAIChatResultsStore((s) => s.toolDataByMessageId);
  const setMessageToolData = useAIChatResultsStore((s) => s.setMessageToolData);

  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [pendingTurn, setPendingTurn] = useState<{
    conversationId: string | null;
    content: string;
  } | null>(null);
  const [turnErrorByConv, setTurnErrorByConv] = useState<Record<string, ChatTurnError | null>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const conversationsQuery = useQuery({
    queryKey: queryKeys.ai.conversations({ limit: 50, offset: 0 }),
    queryFn: () => aiApi.listConversations({ limit: 50, offset: 0 }),
  });

  const conversations = conversationsQuery.data?.items ?? [];

  useEffect(() => {
    if (!selectedConversationId && conversations.length > 0 && conversations[0]) {
      setSelectedConversationId(conversations[0].id);
    }
  }, [conversations, selectedConversationId]);

  const activeConversation =
    conversations.find((c) => c.id === selectedConversationId) ?? null;

  const messagesQuery = useQuery({
    queryKey: queryKeys.ai.messages(selectedConversationId ?? "none", {
      limit: 100,
      offset: 0,
    }),
    queryFn: async () => {
      const firstPage = await aiApi.listMessages(selectedConversationId!, {
        limit: 100,
        offset: 0,
      });
      if (firstPage.total > firstPage.items.length) {
        const tailOffset = Math.max(0, firstPage.total - 100);
        return aiApi.listMessages(selectedConversationId!, {
          limit: 100,
          offset: tailOffset,
        });
      }
      return firstPage;
    },
    enabled: Boolean(selectedConversationId),
  });

  const messages = messagesQuery.data?.items ?? [];
  const activeErrorKey = selectedConversationId ?? "__new__";
  const activeTurnError = turnErrorByConv[activeErrorKey] ?? null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, pendingTurn, activeTurnError]);

  const sendMutation = useMutation({
    mutationFn: async ({
      conversationId,
      content,
    }: {
      conversationId: string | null;
      content: string;
      knownMessageIds: Set<string>;
    }) => {
      let targetId = conversationId;
      if (!targetId) {
        const autoTitle = content.length > 60 ? `${content.slice(0, 57)}…` : content;
        const created = await aiApi.createConversation({ title: autoTitle });
        targetId = created.id;
        setPendingTurn({ conversationId: created.id, content });
        setSelectedConversationId(created.id);
      }
      const chatResponse = await aiApi.chat(targetId, { content });

      // Fetch the updated message list so we bind tool data strictly to the new assistant message ID.
      const firstPage = await aiApi.listMessages(targetId, { limit: 100, offset: 0 });
      const latestMessagesPage =
        firstPage.total > firstPage.items.length
          ? await aiApi.listMessages(targetId, {
              limit: 100,
              offset: Math.max(0, firstPage.total - 100),
            })
          : firstPage;

      return { chatResponse, latestMessagesPage };
    },
    onMutate: ({ conversationId, content }) => {
      const errKey = conversationId ?? "__new__";
      setTurnErrorByConv((prev) => ({ ...prev, [errKey]: null }));
      setPendingTurn({ conversationId, content });
      setDraft("");
    },
    onSuccess: async ({ chatResponse, latestMessagesPage }, variables) => {
      setPendingTurn(null);
      const convId = chatResponse.conversation_id;

      await queryClient.cancelQueries({
        queryKey: queryKeys.ai.messages(convId, { limit: 100, offset: 0 }),
      });

      // Update messages cache immediately with the fetched messages.
      queryClient.setQueryData(
        queryKeys.ai.messages(convId, { limit: 100, offset: 0 }),
        latestMessagesPage,
      );

      // Find the newly created assistant message for this exact chat response.
      const assistantMessages = latestMessagesPage.items.filter(
        (m: MessageResponse) => m.role === "assistant",
      );
      const newAssistantMsg =
        [...assistantMessages]
          .reverse()
          .find((m) => !variables.knownMessageIds.has(m.id)) ??
        assistantMessages[assistantMessages.length - 1];

      if (
        newAssistantMsg &&
        chatResponse.execution_status === "success" &&
        chatResponse.data
      ) {
        setMessageToolData(newAssistantMsg.id, chatResponse.data);
      }

      void queryClient.invalidateQueries({ queryKey: queryKeys.ai.conversations({ limit: 50, offset: 0 }) });
    },
    onError: (err, variables) => {
      setPendingTurn(null);
      const parsed = parseApiError(err, "Unable to complete AI request");
      const errKey = variables.conversationId ?? "__new__";
      setTurnErrorByConv((prev) => ({
        ...prev,
        [errKey]: {
          message: parsed.message,
          failedPrompt: variables.content,
        },
      }));
      // Refresh messages in case the backend already saved the user message before a tool error.
      if (variables.conversationId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.ai.messages(variables.conversationId, { limit: 100, offset: 0 }),
        });
      }
    },
  });

  const handleSend = (text?: string) => {
    const content = (text ?? draft).trim();
    if (!content || sendMutation.isPending) return;
    const knownMessageIds = new Set(messages.map((m) => m.id));
    sendMutation.mutate({
      conversationId: selectedConversationId,
      content,
      knownMessageIds,
    });
  };

  const handleRetry = () => {
    if (!activeTurnError || sendMutation.isPending) return;
    const knownMessageIds = new Set(messages.map((m) => m.id));
    sendMutation.mutate({
      conversationId: selectedConversationId,
      content: activeTurnError.failedPrompt,
      knownMessageIds,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const showPendingForCurrentConv =
    pendingTurn !== null && pendingTurn.conversationId === selectedConversationId;

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Inventory Assistant"
        description="Ask natural-language questions about your organization's inventory using tenant-scoped read-only tools."
        actions={
          <Button onClick={() => setNewModalOpen(true)}>
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            New conversation
          </Button>
        }
      />

      {!hasAnalytics && (
        <PermissionNotice
          permission="analytics.read"
          feature="AI Low-Stock Analytics Tool"
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Conversation History Sidebar */}
        <Card className="lg:col-span-4 xl:col-span-3 flex flex-col overflow-hidden lg:h-[calc(100dvh-14.5rem)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Conversations ({conversationsQuery.data?.total ?? 0})
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setNewModalOpen(true)}
              className="h-7 px-2 text-xs"
            >
              + New
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-60 lg:max-h-none">
            {conversationsQuery.isLoading ? (
              <div className="space-y-2 p-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : conversationsQuery.isError ? (
              <div className="p-2">
                <ErrorState
                  error={conversationsQuery.error}
                  onRetry={() => void conversationsQuery.refetch()}
                />
              </div>
            ) : conversations.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-slate-500">
                No conversations yet. Ask a question on the right to start one.
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === selectedConversationId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedConversationId(conv.id)}
                    className={cn(
                      "w-full rounded-lg px-3 py-2.5 text-left transition-colors",
                      isSelected
                        ? "bg-indigo-50 text-indigo-950"
                        : "text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <p className="truncate text-xs font-medium">
                      {conv.title || `Untitled (${shortId(conv.id)})`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatDateTime(conv.updated_at)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Active Chat Thread */}
        <Card className="lg:col-span-8 xl:col-span-9 flex flex-col overflow-hidden h-[640px] lg:h-[calc(100dvh-14.5rem)]">
          {/* Thread Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  {activeConversation
                    ? activeConversation.title || `Conversation ${shortId(activeConversation.id)}`
                    : "Start a new conversation"}
                </h2>
              </div>
              {activeConversation?.summary && (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {activeConversation.summary}
                </p>
              )}
            </div>
            <Badge variant="indigo" className="text-[11px]">
              Read-only AI Assistant
            </Badge>
          </div>

          {/* Messages Viewport */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-slate-50/40">
            {selectedConversationId && messagesQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-2/3 ml-auto" />
                <Skeleton className="h-24 w-3/4" />
              </div>
            ) : selectedConversationId && messagesQuery.isError ? (
              <ErrorState
                error={messagesQuery.error}
                onRetry={() => void messagesQuery.refetch()}
              />
            ) : messages.length === 0 && !showPendingForCurrentConv && !activeTurnError ? (
              <div className="flex h-full flex-col items-center justify-center py-8">
                <EmptyState
                  icon={Bot}
                  title="Ask StockPilot AI about your inventory"
                  description="Currently backed by the Low-Stock Analytics tool (with intent classification, query rewriting, and strict tenant isolation)."
                  className="border-0 bg-transparent py-4"
                />
                <div className="mt-2 flex flex-wrap justify-center gap-2 max-w-xl">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sendMutation.isPending}
                      onClick={() => handleSend(prompt)}
                      className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const intent =
                    typeof msg.message_metadata?.intent === "string"
                      ? msg.message_metadata.intent
                      : null;
                  const execStatus =
                    typeof msg.message_metadata?.execution_status === "string"
                      ? msg.message_metadata.execution_status
                      : null;

                  const statusBadge = getExecutionStatusBadge(execStatus);
                  const msgToolData = !isUser ? toolDataByMessageId[msg.id] : undefined;
                  const canShowToolData = isRenderableLowStockToolData(msgToolData, execStatus);

                  return (
                    <div
                      key={msg.id}
                      className={cn("flex gap-3", isUser ? "justify-end" : "justify-start")}
                    >
                      {!isUser && (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                          <Bot className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}

                      <div
                        className={cn(
                          "max-w-[88%] rounded-xl px-4 py-3 text-sm",
                          isUser
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "border border-slate-200 bg-white text-slate-800 shadow-2xs",
                        )}
                      >
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                        {!isUser && (intent || statusBadge) && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {intent && (
                              <Badge variant="default" className="font-mono text-[10px]">
                                {intent}
                              </Badge>
                            )}
                            {statusBadge && (
                              <Badge variant={statusBadge.variant} className="text-[10px]">
                                {statusBadge.label}
                              </Badge>
                            )}
                          </div>
                        )}

                        {canShowToolData && <LowStockResultCard data={msgToolData} />}

                        <p
                          className={cn(
                            "mt-1.5 text-[10px]",
                            isUser ? "text-indigo-100" : "text-slate-400",
                          )}
                        >
                          {formatDateTime(msg.created_at)}
                        </p>
                      </div>

                      {isUser && (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                          <UserIcon className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                  );
                })}

                {showPendingForCurrentConv && (
                  <>
                    <div className="flex justify-end gap-3">
                      <div className="max-w-[85%] rounded-xl bg-indigo-600 px-4 py-3 text-sm text-white shadow-xs">
                        <p className="whitespace-pre-wrap leading-relaxed">{pendingTurn.content}</p>
                      </div>
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                        <UserIcon className="h-4 w-4" aria-hidden="true" />
                      </div>
                    </div>
                    <div className="flex justify-start gap-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                        <Bot className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 shadow-2xs">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" aria-hidden="true" />
                        Analyzing query &amp; running approved tools…
                      </div>
                    </div>
                  </>
                )}

                {activeTurnError && (
                  <div
                    role="alert"
                    className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-xs text-rose-900 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">Unable to complete AI request</p>
                        <p className="mt-0.5 text-rose-800">{activeTurnError.message}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="bg-white"
                        onClick={handleRetry}
                        isLoading={sendMutation.isPending}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Retry
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setTurnErrorByConv((prev) => ({ ...prev, [activeErrorKey]: null }))
                        }
                      >
                        Dismiss
                      </Button>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Prompt Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="border-t border-slate-200 bg-white p-3.5"
          >
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label htmlFor="ai-prompt-input" className="sr-only">
                  Ask StockPilot AI
                </label>
                <Textarea
                  id="ai-prompt-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about low-stock products (e.g. “Which items have fewer than 5 units available?”)…"
                  rows={2}
                  maxLength={20000}
                  disabled={sendMutation.isPending}
                  className="min-h-[44px] max-h-36 resize-y"
                />
              </div>
              <Button
                type="submit"
                disabled={!draft.trim() || sendMutation.isPending}
                isLoading={sendMutation.isPending}
                aria-label="Send message"
                className="h-10 px-4"
              >
                <SendHorizontal className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Press <kbd className="rounded border border-slate-200 px-1 font-mono">Enter</kbd> to
              send, <kbd className="rounded border border-slate-200 px-1 font-mono">Shift+Enter</kbd>{" "}
              for a new line. Read-only queries only.
            </p>
          </form>
        </Card>
      </div>

      <NewConversationModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreated={(conv) => setSelectedConversationId(conv.id)}
      />
    </div>
  );
}
