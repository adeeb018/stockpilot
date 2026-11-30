
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.conversation import Conversation, Message


class ConversationService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_conversation(
        self,
        organization_id: UUID,
        user_id: UUID,
        title: str | None = None,
    ) -> Conversation:
        conversation = Conversation(
            organization_id=organization_id,
            user_id=user_id,
            title=title,
        )

        self.db.add(conversation)

        try:
            await self.db.commit()
            await self.db.refresh(conversation)
            return conversation
        except Exception:
            await self.db.rollback()
            raise

    async def list_conversations(
        self,
        organization_id: UUID,
        user_id: UUID,
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[Conversation], int]:
        filters = (
            Conversation.organization_id == organization_id,
            Conversation.user_id == user_id,
        )

        total_result = await self.db.execute(
            select(func.count(Conversation.id)).where(*filters)
        )
        total = total_result.scalar_one()

        result = await self.db.execute(
            select(Conversation)
            .where(*filters)
            .order_by(
                Conversation.updated_at.desc(),
                Conversation.id.desc(),
            )
            .limit(limit)
            .offset(offset)
        )

        return list(result.scalars().all()), total

    async def get_conversation(
        self,
        conversation_id: UUID,
        organization_id: UUID,
        user_id: UUID,
    ) -> Conversation:
        result = await self.db.execute(
            select(Conversation).where(
                Conversation.id == conversation_id,
                Conversation.organization_id == organization_id,
                Conversation.user_id == user_id,
            )
        )

        conversation = result.scalar_one_or_none()

        if conversation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )

        return conversation

    async def list_messages(
        self,
        conversation_id: UUID,
        organization_id: UUID,
        user_id: UUID,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Message], int]:
        # Verify ownership before querying the messages.
        await self.get_conversation(
            conversation_id=conversation_id,
            organization_id=organization_id,
            user_id=user_id,
        )

        filters = (
            Message.conversation_id == conversation_id,
            Message.organization_id == organization_id,
        )

        total_result = await self.db.execute(
            select(func.count(Message.id)).where(*filters)
        )
        total = total_result.scalar_one()

        result = await self.db.execute(
            select(Message)
            .where(*filters)
            .order_by(Message.created_at.asc(), Message.id.asc())
            .limit(limit)
            .offset(offset)
        )

        return list(result.scalars().all()), total

    async def add_user_message(
        self,
        conversation_id: UUID,
        organization_id: UUID,
        user_id: UUID,
        content: str,
    ) -> Message:
        conversation = await self.get_conversation(
            conversation_id=conversation_id,
            organization_id=organization_id,
            user_id=user_id,
        )

        message = Message(
            organization_id=organization_id,
            conversation_id=conversation_id,
            role="user",
            content=content,
            message_metadata={},
        )

        conversation.updated_at = datetime.now(timezone.utc)

        self.db.add(message)

        try:
            await self.db.commit()
            await self.db.refresh(message)
            return message
        except Exception:
            await self.db.rollback()
            raise

    
    async def add_assistant_message(
        self,
        conversation_id: UUID,
        organization_id: UUID,
        user_id: UUID,
        content: str,
        message_metadata: dict | None = None,
    ) -> Message:
        conversation = await self.get_conversation(
            conversation_id=conversation_id,
            organization_id=organization_id,
            user_id=user_id,
        )

        message = Message(
            organization_id=organization_id,
            conversation_id=conversation_id,
            role="assistant",
            content=content,
            message_metadata=message_metadata or {},
        )

        conversation.updated_at = datetime.now(timezone.utc)

        self.db.add(message)

        try:
            await self.db.commit()
            await self.db.refresh(message)
            return message
        except Exception:
            await self.db.rollback()
            raise
