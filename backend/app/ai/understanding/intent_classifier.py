
import json
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from app.ai.client import create_openrouter_client
from app.core.config import get_settings


Intent = Literal[
    "LOW_STOCK",
    "STOCK_LEVEL",
    "INVENTORY_MOVEMENTS",
    "INVENTORY_VALUATION",
    "WAREHOUSE_SUMMARY",
    "ORDER_STATUS",
    "GENERAL_QUESTION",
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

Your task is to classify the user's standalone question into exactly
one of these intents:

1. LOW_STOCK
   Questions about products below their reorder level or low-stock alerts.
   Examples:
   - Which products are running low?
   - Show me low-stock products.
   - What items need restocking?

2. STOCK_LEVEL
   Questions about current stock quantities for a product or warehouse.
   Examples:
   - How many units of Product A are available?
   - What is the stock level in Warehouse 1?
   - Where is Product A stored?

3. INVENTORY_MOVEMENTS
   Questions about stock movement history, adjustments, transfers,
   receipts, or fulfillment movements.
   Examples:
   - Show recent stock movements.
   - How many units were transferred yesterday?
   - Show the adjustment history.

4. INVENTORY_VALUATION
   Questions about the monetary value of inventory.
   Examples:
   - What is the total inventory value?
   - Show the value of our current stock.

5. WAREHOUSE_SUMMARY
   Questions about inventory quantities or summaries grouped by warehouse.
   Examples:
   - Summarize stock across warehouses.
   - Which warehouse has the most inventory?

6. ORDER_STATUS
   Questions about orders and their statuses.
   Examples:
   - Which orders are pending?
   - Show confirmed orders.
   - What is the status of order SO-1001?

7. GENERAL_QUESTION
   General questions that do not require retrieving StockPilot account data.
   Examples:
   - What is inventory management?
   - Explain the difference between FIFO and LIFO.

8. UNSUPPORTED
   Requests outside the capabilities of StockPilot, or requests to perform
   actions that are not supported by the available read-only assistant.
   Examples:
   - Delete Product A.
   - Adjust stock by 50 units.
   - Send an invoice to a customer.

Rules:
- Classify based on the user's actual intent, not isolated keywords.
- Use the standalone question supplied to you.
- Do not answer the question.
- Do not generate SQL.
- Do not call tools.
- Do not assume that a product, warehouse, or order exists.
- Do not interpret a request to modify data as a read-only query.
- If the intent cannot be determined confidently, set
  needs_clarification to true and provide a concise question.
- Use UNSUPPORTED for clearly unsupported operations.
- Return only valid JSON matching this structure:

{
  "intent": "LOW_STOCK",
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
            result = IntentClassificationOutput.model_validate_json(content)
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
