
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthContext, get_current_context
from app.db.session import get_db
from app.schemas.ai import (
    ConversationCreate,
    ConversationListResponse,
    ConversationResponse,
    MessageCreate,
    MessageListResponse,
    MessageResponse,
)
from app.services.conversation_service import ConversationService


router = APIRouter(prefix="/ai", tags=["AI Conversations"])


@router.post(
    "/conversations",
    response_model=ConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_conversation(
    data: ConversationCreate,
    context: AuthContext = Depends(get_current_context),
    db: AsyncSession = Depends(get_db),
):
    service = ConversationService(db)

    return await service.create_conversation(
        organization_id=context.organization.id,
        user_id=context.user.id,
        title=data.title,
    )


@router.get(
    "/conversations",
    response_model=ConversationListResponse,
)
async def list_conversations(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    context: AuthContext = Depends(get_current_context),
    db: AsyncSession = Depends(get_db),
):
    service = ConversationService(db)

    items, total = await service.list_conversations(
        organization_id=context.organization.id,
        user_id=context.user.id,
        limit=limit,
        offset=offset,
    )

    return ConversationListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/conversations/{conversation_id}",
    response_model=ConversationResponse,
)
async def get_conversation(
    conversation_id: UUID,
    context: AuthContext = Depends(get_current_context),
    db: AsyncSession = Depends(get_db),
):
    service = ConversationService(db)

    return await service.get_conversation(
        conversation_id=conversation_id,
        organization_id=context.organization.id,
        user_id=context.user.id,
    )


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=MessageListResponse,
)
async def list_messages(
    conversation_id: UUID,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    context: AuthContext = Depends(get_current_context),
    db: AsyncSession = Depends(get_db),
):
    service = ConversationService(db)

    items, total = await service.list_messages(
        conversation_id=conversation_id,
        organization_id=context.organization.id,
        user_id=context.user.id,
        limit=limit,
        offset=offset,
    )

    return MessageListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_user_message(
    conversation_id: UUID,
    data: MessageCreate,
    context: AuthContext = Depends(get_current_context),
    db: AsyncSession = Depends(get_db),
):
    service = ConversationService(db)

    return await service.add_user_message(
        conversation_id=conversation_id,
        organization_id=context.organization.id,
        user_id=context.user.id,
        content=data.content,
    )
