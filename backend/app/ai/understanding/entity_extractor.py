
import json
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from app.ai.client import create_openrouter_client
from app.core.config import get_settings


ComparisonOperator = Literal[
    "eq",
    "gt",
    "gte",
    "lt",
    "lte",
]


class ExtractedEntitiesOutput(BaseModel):
    product_names: list[str] = Field(default_factory=list)
    warehouse_names: list[str] = Field(default_factory=list)
    category_names: list[str] = Field(default_factory=list)

    date_expression: str | None = None

    order_statuses: list[str] = Field(default_factory=list)

    movement_types: list[str] = Field(default_factory=list)

    quantity_value: float | None = None
    quantity_operator: ComparisonOperator | None = None

    needs_clarification: bool = False
    clarification_question: str | None = None


class ExtractedEntities(BaseModel):
    product_names: list[str]
    warehouse_names: list[str]
    category_names: list[str]

    date_expression: str | None

    order_statuses: list[str]
    movement_types: list[str]

    quantity_value: float | None
    quantity_operator: ComparisonOperator | None

    needs_clarification: bool
    clarification_question: str | None


SYSTEM_PROMPT = """
You are the entity extraction component of StockPilot,
an inventory management SaaS application.

Extract entities and filters from the user's standalone question.

Return only valid JSON with this structure:

{
  "product_names": [],
  "warehouse_names": [],
  "category_names": [],
  "date_expression": null,
  "order_statuses": [],
  "movement_types": [],
  "quantity_value": null,
  "quantity_operator": null,
  "needs_clarification": false,
  "clarification_question": null
}

Extraction rules:

1. Product names:
   Extract explicitly mentioned product names.
   Do not invent product names.

2. Warehouse names:
   Extract explicitly mentioned warehouse names.
   Do not infer a warehouse from the user's location.

3. Category names:
   Extract explicitly mentioned product categories.

4. Date expression:
   Preserve the date expression as written by the user.
   Examples: "today", "yesterday", "last month",
   "between January and March", "past 7 days".
   Do not calculate dates or invent a year.

5. Order statuses:
   Extract explicit order statuses.
   Use uppercase values where possible, such as:
   DRAFT, CONFIRMED, CANCELLED, FULFILLED.

6. Movement types:
   Extract explicit inventory movement types.
   Use uppercase values where possible, such as:
   ADJUSTMENT, TRANSFER_IN, TRANSFER_OUT, FULFILLMENT.

7. Quantity:
   Extract a numeric quantity only when the user explicitly
   specifies one as a filter or condition.
   Examples:
   - "more than 10 units" => quantity_value: 10,
     quantity_operator: "gt"
   - "at least 20 units" => quantity_value: 20,
     quantity_operator: "gte"
   - "exactly 5 units" => quantity_value: 5,
     quantity_operator: "eq"

8. If the user asks about multiple products or warehouses,
   extract all explicitly mentioned names.

9. Do not return database IDs, SQL, or guessed values.

10. Entity extraction must never request clarification merely
    because an optional filter is missing.

11. Do not independently resolve conversational references.
    The QueryRewriter has already converted the question into
    a standalone question using conversation history.

12. Do not determine whether the user's analytical question
    can be answered. That is the responsibility of the SQL
    generation and validation pipeline.

13. Always return:
    needs_clarification: false
    clarification_question: null

14. If no product, warehouse, category, date, or quantity
    is specified, return empty arrays and null values.

15. Do not answer the user's question.

Use null for unavailable optional scalar values and empty
arrays for unavailable lists.
"""


class EntityExtractor:
    async def extract(
        self,
        standalone_query: str,
    ) -> ExtractedEntities:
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
                max_tokens=400,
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
                "OpenRouter returned an empty entity extraction response"
            )

        try:
            result = ExtractedEntitiesOutput.model_validate_json(content)
        except (ValidationError, ValueError) as exc:
            raise RuntimeError(
                "OpenRouter returned invalid entity extraction output"
            ) from exc

        return ExtractedEntities(
            product_names=result.product_names,
            warehouse_names=result.warehouse_names,
            category_names=result.category_names,
            date_expression=result.date_expression,
            order_statuses=result.order_statuses,
            movement_types=result.movement_types,
            quantity_value=result.quantity_value,
            quantity_operator=result.quantity_operator,
            needs_clarification=False,
            clarification_question=None,
        )
