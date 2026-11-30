import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { aiApi } from "@/api/ai.api";
import { queryKeys } from "@/hooks/queryKeys";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { ConversationResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";

const conversationSchema = z.object({
  title: z.string().trim().max(200, "Title cannot exceed 200 characters").optional(),
});

type ConversationFormValues = z.infer<typeof conversationSchema>;

interface NewConversationModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (conversation: ConversationResponse) => void;
}

export function NewConversationModal({
  open,
  onClose,
  onCreated,
}: NewConversationModalProps) {
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ConversationFormValues>({
    resolver: zodResolver(conversationSchema),
    mode: "onTouched",
    defaultValues: { title: "" },
  });

  useEffect(() => {
    if (open) reset({ title: "" });
  }, [open, reset]);

  const mutation = useMutation({
    mutationFn: (values: ConversationFormValues) =>
      aiApi.createConversation({
        title: values.title ? values.title : null,
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.ai.all });
      onCreated(created);
      onClose();
    },
    onError: (err) => {
      toast.error("Unable to start conversation", parseApiError(err).message);
    },
  });

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="New AI conversation"
      description="Create a conversation thread for asking StockPilot inventory questions."
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
        className="space-y-4"
      >
        <FormField
          id="conv-title"
          label="Conversation title (optional)"
          hint="Leave blank to create an untitled thread."
          error={errors.title?.message}
        >
          <Input
            id="conv-title"
            placeholder="e.g. Weekly low-stock review"
            error={Boolean(errors.title)}
            {...register("title")}
          />
        </FormField>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={mutation.isPending}>
            Start conversation
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
