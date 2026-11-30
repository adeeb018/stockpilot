
from dataclasses import dataclass
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.conversation import Conversation, Message


@dataclass
class ConversationMemory:
    conversation_id: UUID
    title: str | None
    summary: str | None
    messages: list[dict[str, str]]


class ConversationManager:
    def __init__(
        self,
        db: AsyncSession,
        recent_message_limit: int = 20,
    ):
        if not 1 <= recent_message_limit <= 100:
            raise ValueError("recent_message_limit must be between 1 and 100")

        self.db = db
        self.recent_message_limit = recent_message_limit

    async def load_memory(
        self,
        conversation_id: UUID,
        organization_id: UUID,
        user_id: UUID,
    ) -> ConversationMemory:
        # Verify ownership before loading any conversation history.
        conversation_result = await self.db.execute(
            select(Conversation).where(
                Conversation.id == conversation_id,
                Conversation.organization_id == organization_id,
                Conversation.user_id == user_id,
            )
        )

        conversation = conversation_result.scalar_one_or_none()

        if conversation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )

        # Load the newest messages first so the query can use the limit.
        messages_result = await self.db.execute(
            select(Message)
            .where(
                Message.conversation_id == conversation_id,
                Message.organization_id == organization_id,
                Message.role.in_(["user", "assistant"]),
            )
            .order_by(
                Message.created_at.desc(),
                Message.id.desc(),
            )
            .limit(self.recent_message_limit)
        )

        recent_messages = list(messages_result.scalars().all())

        # Reverse the result so the AI receives chronological history.
        recent_messages.reverse()

        return ConversationMemory(
            conversation_id=conversation.id,
            title=conversation.title,
            summary=conversation.summary,
            messages=[
                {
                    "role": message.role,
                    "content": message.content,
                }
                for message in recent_messages
            ],
        )
