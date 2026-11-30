
import json

from app.ai.client import create_openrouter_client
from app.ai.sql.schema_catalog import get_schema_catalog


SYSTEM_PROMPT = """
You are a PostgreSQL expert generating read-only analytical SQL
for a multi-tenant inventory management application.

Your task is to convert the user's question into one PostgreSQL SELECT query.

Rules:
1. Generate PostgreSQL-compatible SQL.
2. Only use tables and columns present in the supplied schema.
3. Only generate SELECT queries.
4. Never generate INSERT, UPDATE, DELETE, DROP, ALTER, CREATE,
   TRUNCATE, GRANT, REVOKE, or other modification statements.
5. Never use multiple SQL statements.
6. Never access users, permissions, auth_sessions, conversations,
   messages, or other tables outside the supplied schema.
7. Never attempt to set or modify PostgreSQL session configuration.
8. Do not invent table names, column names, or relationships.
9. Include organization_id in joins between tenant-scoped tables
   where applicable.
10. For available stock, calculate:
    quantity_on_hand - quantity_reserved.
11. Use explicit column names instead of SELECT *.
12. Add reasonable LIMIT values to queries returning multiple rows.
13. Use PostgreSQL date/time expressions where appropriate.
14. Do not include markdown code fences.

AGGREGATION RULES:

1. When the question asks for totals, sums, averages, counts,
   maximums, or minimums, use the appropriate aggregate function.

2. When using GROUP BY, every selected expression must either:
   - Appear in the GROUP BY clause, or
   - Be wrapped in an aggregate function.

3. Never select raw inventory quantity columns when grouping
   by warehouse, category, or product.

4. Available stock is:
   quantity_on_hand - quantity_reserved

5. When calculating total available stock, use:
   SUM(quantity_on_hand - quantity_reserved)

6. Example:

   User question:
   Which warehouses have the highest total available stock?

   Correct SQL:
   SELECT
       w.id,
       w.name,
       SUM(
           ib.quantity_on_hand - ib.quantity_reserved
       ) AS total_available_stock
   FROM warehouses w
   JOIN inventory_balances ib
       ON w.id = ib.warehouse_id
       AND w.organization_id = ib.organization_id
   GROUP BY w.id, w.name
   ORDER BY total_available_stock DESC
   LIMIT 10;

Return ONLY valid JSON in this format:

{
    "sql": "SELECT ...",
    "explanation": "Brief explanation of what the query retrieves"
}

If the question cannot be answered using the supplied schema,
return an empty SQL string and explain why.
"""


class SQLGenerator:

    def __init__(self):
        self.client = create_openrouter_client()

    async def generate(
        self,
        question: str,
        conversation_context: str | None = None,
    ) -> dict:

        schema = get_schema_catalog()

        user_prompt = f"""
Database schema:

{json.dumps(schema, indent=2)}

Conversation context:
{conversation_context or "No previous context"}

User question:
{question}

Generate the SQL query.
"""

        response = await self.client.chat.completions.create(
            model="openai/gpt-4o-mini",
            messages=[
                {
                    "role": "system",
                    "content": SYSTEM_PROMPT,
                },
                {
                    "role": "user",
                    "content": user_prompt,
                },
            ],
            temperature=0,
            response_format={"type": "json_object"},
        )

        content = response.choices[0].message.content

        if not content:
            raise ValueError("SQL generator returned an empty response")

        result = json.loads(content)

        sql = result.get("sql")
        explanation = result.get("explanation")

        if not isinstance(sql, str):
            raise ValueError("SQL generator returned an invalid SQL field")

        if not isinstance(explanation, str):
            raise ValueError("SQL generator returned an invalid explanation")

        return {
            "sql": sql.strip(),
            "explanation": explanation.strip(),
        }
