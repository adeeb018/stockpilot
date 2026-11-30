
import json

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.conversation.manager import ConversationManager
from app.ai.understanding.entity_extractor import (
    EntityExtractor,
    ExtractedEntities,
)
from app.ai.understanding.intent_classifier import (
    IntentClassification,
    IntentClassifier,
)
from app.ai.understanding.query_rewriter import (
    QueryRewriter,
    RewrittenQuery,
)
from app.ai.response.generator import ResponseGenerator

from app.ai.sql.database import get_ai_database_engine
from app.ai.sql.query_service import SQLQueryService


@dataclass
class OrchestrationResult:
    original_query: str
    standalone_query: str
    rewrite: RewrittenQuery
    classification: IntentClassification | None
    entities: ExtractedEntities | None
    requires_clarification: bool
    clarification_question: str | None


class AIOrchestrator:

    MIN_INTENT_CONFIDENCE = 0.65

    def __init__(self, db: AsyncSession):
        self.db = db

        self.conversation_manager = ConversationManager(db)
        self.query_rewriter = QueryRewriter()
        self.intent_classifier = IntentClassifier()
        self.entity_extractor = EntityExtractor()
        self.response_generator = ResponseGenerator()

        # New dynamic SQL execution path.
        self.sql_query_service = SQLQueryService(
            engine=get_ai_database_engine()
        )

    async def prepare_request(
        self,
        conversation_id: UUID,
        organization_id: UUID,
        user_id: UUID,
        user_query: str,
    ) -> OrchestrationResult:

        query = user_query.strip()

        if not query:
            raise ValueError("User query cannot be empty")

        # 1. Load conversation memory.
        memory = await self.conversation_manager.load_memory(
            conversation_id=conversation_id,
            organization_id=organization_id,
            user_id=user_id,
        )

        # 2. Rewrite follow-up questions.
        rewrite = await self.query_rewriter.rewrite(
            user_query=query,
            memory=memory,
        )

        if rewrite.needs_clarification:
            return OrchestrationResult(
                original_query=query,
                standalone_query=rewrite.standalone_query,
                rewrite=rewrite,
                classification=None,
                entities=None,
                requires_clarification=True,
                clarification_question=rewrite.clarification_question,
            )

        # 3. Classify the standalone question.
        classification = await self.intent_classifier.classify(
            rewrite.standalone_query
        )

        if classification.needs_clarification:
            return OrchestrationResult(
                original_query=query,
                standalone_query=rewrite.standalone_query,
                rewrite=rewrite,
                classification=classification,
                entities=None,
                requires_clarification=True,
                clarification_question=(
                    classification.clarification_question
                ),
            )

        if classification.confidence < self.MIN_INTENT_CONFIDENCE:
            return OrchestrationResult(
                original_query=query,
                standalone_query=rewrite.standalone_query,
                rewrite=rewrite,
                classification=classification,
                entities=None,
                requires_clarification=True,
                clarification_question=(
                    "Could you clarify what information you're looking for?"
                ),
            )

        # 4. General questions and unsupported requests
        # do not need inventory entity extraction.
        if classification.intent in {
            "GENERAL_QUESTION",
            "OPERATIONAL_ACTION",
            "UNSUPPORTED",
        }:
            return OrchestrationResult(
                original_query=query,
                standalone_query=rewrite.standalone_query,
                rewrite=rewrite,
                classification=classification,
                entities=None,
                requires_clarification=False,
                clarification_question=None,
            )

        # 5. Extract entities and preserve existing clarification behavior.
        entities = await self.entity_extractor.extract(
            rewrite.standalone_query
        )

        if entities.needs_clarification:
            return OrchestrationResult(
                original_query=query,
                standalone_query=rewrite.standalone_query,
                rewrite=rewrite,
                classification=classification,
                entities=entities,
                requires_clarification=True,
                clarification_question=entities.clarification_question,
            )

        print("QUERY:", query)
        print("REWRITTEN:", rewrite.standalone_query)
        print("CLASSIFICATION:", classification.intent)
        print("CONFIDENCE:", classification.confidence)
        print("ENTITIES:", entities.model_dump())

        return OrchestrationResult(
            original_query=query,
            standalone_query=rewrite.standalone_query,
            rewrite=rewrite,
            classification=classification,
            entities=entities,
            requires_clarification=False,
            clarification_question=None,
        )

    async def execute_tool(
        self,
        prepared: OrchestrationResult,
        organization_id: UUID,
        permissions: set[str],
    ) -> dict:

        if prepared.requires_clarification:
            return {
                "status": "clarification_required",
                "question": prepared.clarification_question,
            }

        if prepared.classification is None:
            raise ValueError("Request has not been classified")

        intent = prepared.classification.intent

        # General questions do not require database execution.
        if intent == "GENERAL_QUESTION":
            return {
                "status": "general_question",
                "query": prepared.standalone_query,
            }

        if intent == "OPERATIONAL_ACTION":
            return {
                "status": "operational_action",
                "query": prepared.standalone_query,
            }

        if intent == "UNSUPPORTED":
            return {
                "status": "unsupported",
                "query": prepared.standalone_query,
            }

        # Preserve the analytics permission check previously
        # performed by the individual analytical tools.
        if "analytics.read" not in permissions:
            return {
                "status": "permission_denied",
            }

        if prepared.entities is None:
            raise ValueError("Entities have not been extracted")

        # Pass extracted entities as additional context to SQL generation.
        conversation_context = json.dumps(
            {
                "intent": intent,
                "entities": prepared.entities.model_dump(mode="json"),
            },
            default=str,
        )

        # New execution path: Text-to-SQL instead of ToolRegistry.
        result = await self.sql_query_service.execute(
            question=prepared.standalone_query,
            organization_id=organization_id,
            conversation_context=conversation_context,
        )

        if not result["success"]:
            return {
                "status": "cannot_answer",
                "explanation": result["explanation"],
            }

        return {
            "status": "success",
            "intent": intent,
            "standalone_query": prepared.standalone_query,
            "data": {
                "explanation": result["explanation"],
                "rows": result["rows"],
                "row_count": result["row_count"],
            },
        }

    async def generate_answer(
        self,
        prepared: OrchestrationResult,
        execution_result: dict,
    ) -> str:

        status = execution_result.get("status")

        if status == "clarification_required":
            return execution_result["question"]

        if status == "permission_denied":
            return (
                "You don't have permission to view analytical "
                "information for this organization."
            )

        if status == "cannot_answer":
            return execution_result["explanation"]

        if status == "unsupported":
            return (
                "I can help you retrieve and analyze inventory information, "
                "but I cannot modify stock or perform that operation."
            )

        if status == "general_question":
            return (
                "General knowledge responses are not enabled yet. "
                "I can currently answer supported StockPilot inventory questions."
            )

        if status == "operational_action":
            return (
                "This request requires a business operation rather than "
                "an analytical query. Please use the relevant StockPilot "
                "feature to perform this action."
            )

        if status != "success":
            return (
                "I couldn't complete that request. "
                "Please try again."
            )

        return await self.response_generator.generate(
            user_query=prepared.standalone_query,
            intent=execution_result["intent"],
            tool_result=execution_result["data"],
        )
