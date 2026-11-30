
import json
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from app.ai.client import create_openrouter_client
from app.core.config import get_settings


Intent = Literal[
    "ANALYTICAL_QUERY",
    "GENERAL_QUESTION",
    "OPERATIONAL_ACTION",
    "UNSUPPORTED",
]


class IntentClassificationOutput(BaseModel):
    intent: Intent
    confidence: float = Field(ge=0.0, le=1.0)
    needs_clarification: bool = False
    clarification_question: str | None = None


class IntentClassification(BaseModel):
    intent: Intent
    confidence: float
    needs_clarification: bool
    clarification_question: str | None = None


SYSTEM_PROMPT = """
You are the intent classification component of StockPilot,
a multi-tenant inventory management SaaS application.

Classify the user's standalone question into exactly one of
these four intents.

1. ANALYTICAL_QUERY

Use this for questions that retrieve, filter, aggregate, compare,
summarize, or analyze existing StockPilot business data.

Examples:
- Which products have less than 5 available units?
- Show all products in Warehouse A.
- Which warehouse has the highest inventory?
- Show stock movements from the last 7 days.
- Which products have not moved in 30 days?
- What is the total value of our inventory?
- Compare monthly order values.
- How many active reservations do we have?
- What is the average order value?

Important:
Do not restrict this category to predefined inventory reports.
If the user is asking a question that can potentially be answered
by querying the available business database, classify it as
ANALYTICAL_QUERY.

2. GENERAL_QUESTION

Use this for general knowledge questions that do not require
retrieving the user's StockPilot account data.

Examples:
- What is inventory management?
- Explain FIFO and LIFO.
- What is safety stock?
- How does inventory turnover work?

3. OPERATIONAL_ACTION

Use this when the user wants to create, modify, or execute an action
in StockPilot.

Examples:
- Create a product.
- Adjust stock by 50 units.
- Transfer stock to another warehouse.
- Reserve 10 units.
- Fulfill an order.
- Cancel an order.
- Invite a team member.
- Change a member's role.

These requests must never be treated as analytical SQL queries.

4. UNSUPPORTED

Use this for requests outside StockPilot's capabilities or requests
that cannot be handled by the available application.

Examples:
- Send an email to a customer.
- Generate a tax invoice.
- Track a shipment through an external courier.
- Access another organization's private data.

Rules:

- Classify based on the actual intent, not isolated keywords.
- Use the standalone question supplied to you.
- Do not answer the question.
- Do not generate SQL.
- Do not call tools.
- Do not assume that a product, warehouse, or order exists.
- A request to retrieve information is ANALYTICAL_QUERY.
- A request to change business data is OPERATIONAL_ACTION.
- A request to explain a general concept is GENERAL_QUESTION.
- Never classify a modification request as ANALYTICAL_QUERY.
- If the user's intent is genuinely ambiguous, set
  needs_clarification to true and provide a concise question.
- Return only valid JSON matching this structure:

{
    "intent": "ANALYTICAL_QUERY",
    "confidence": 0.98,
    "needs_clarification": false,
    "clarification_question": null
}
"""


class IntentClassifier:

    async def classify(
        self,
        standalone_query: str,
    ) -> IntentClassification:

        query = standalone_query.strip()

        if not query:
            raise ValueError("Query cannot be empty")

        settings = get_settings()

        models = [
            settings.openrouter_model,
            *settings.openrouter_fallbacks,
        ]

        async with create_openrouter_client() as client:
            response = await client.chat.completions.create(
                model=settings.openrouter_model,
                messages=[
                    {
                        "role": "system",
                        "content": SYSTEM_PROMPT,
                    },
                    {
                        "role": "user",
                        "content": json.dumps(
                            {"standalone_question": query},
                            ensure_ascii=False,
                        ),
                    },
                ],
                temperature=0,
                max_tokens=250,
                response_format={"type": "json_object"},
                extra_body=(
                    {"models": models}
                    if len(models) > 1
                    else None
                ),
            )

        content = response.choices[0].message.content

        if not content:
            raise RuntimeError(
                "OpenRouter returned an empty intent classification"
            )

        try:
            result = IntentClassificationOutput.model_validate_json(
                content
            )
        except (ValidationError, ValueError) as exc:
            raise RuntimeError(
                "OpenRouter returned an invalid intent classification"
            ) from exc

        return IntentClassification(
            intent=result.intent,
            confidence=result.confidence,
            needs_clarification=result.needs_clarification,
            clarification_question=result.clarification_question,
        )
