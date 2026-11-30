
from uuid import UUID

from sqlalchemy.exc import  ProgrammingError
from sqlalchemy.ext.asyncio import AsyncEngine

from app.ai.sql.sql_generator import SQLGenerator
from app.ai.sql.sql_executor import SQLExecutor
from app.ai.sql.sql_validator import SQLValidator


class SQLQueryService:

    def __init__(self, engine: AsyncEngine):
        self.generator = SQLGenerator()
        self.validator = SQLValidator()
        self.executor = SQLExecutor(
            engine=engine,
            validator=self.validator,
        )

    async def execute(
        self,
        question: str,
        organization_id: UUID,
        conversation_context: str | None = None,
    ) -> dict:

        # First SQL generation.
        generated = await self.generator.generate(
            question=question,
            conversation_context=conversation_context,
        )

        sql = generated.get("sql")
        explanation = generated.get("explanation", "")

        if not sql:
            return {
                "success": False,
                "sql": None,
                "explanation": explanation,
                "rows": [],
                "row_count": 0,
                "retry_attempted": False,
            }

        # Validate and execute the first query.
        validated_sql = self.validator.validate(sql)

        try:
            rows = await self.executor.execute(
                sql=validated_sql,
                organization_id=organization_id,
            )

            return {
                "success": True,
                "sql": validated_sql,
                "explanation": explanation,
                "rows": rows,
                "row_count": len(rows),
                "retry_attempted": False,
            }

        except ProgrammingError as first_error:

            if not self.is_correctable_error(first_error):
                raise

            database_error = str(first_error.orig)

            correction_context = f"""
Previous SQL attempt failed during PostgreSQL execution.

Original user question:
{question}

Previously generated SQL:
{sql}

PostgreSQL error:
{database_error}

Your task:
Generate a corrected PostgreSQL SELECT query that answers
the original user question.

Important:
- Fix the actual SQL error.
- Follow the supplied schema catalog.
- Preserve the original business intent.
- Use correct GROUP BY and aggregate expressions.
- Do not introduce unauthorized tables or columns.
- Do not attempt database modifications.
- Do not bypass tenant isolation.
- Return the same JSON structure as before.
"""

            if conversation_context:
                correction_context = (
                    conversation_context
                    + "\n\n"
                    + correction_context
                )

            # Second SQL generation.
            corrected = await self.generator.generate(
                question=question,
                conversation_context=correction_context,
            )

            corrected_sql = corrected.get("sql")
            corrected_explanation = corrected.get(
                "explanation",
                "",
            )

            if not corrected_sql:
                return {
                    "success": False,
                    "sql": None,
                    "explanation": (
                        "I couldn't generate a corrected query "
                        "for this question."
                    ),
                    "rows": [],
                    "row_count": 0,
                    "retry_attempted": True,
                }

            # Validate corrected SQL. Security violations are not retried.
            validated_corrected_sql = self.validator.validate(
                corrected_sql
            )

            try:
                rows = await self.executor.execute(
                    sql=validated_corrected_sql,
                    organization_id=organization_id,
                )

                return {
                    "success": True,
                    "sql": validated_corrected_sql,
                    "explanation": corrected_explanation,
                    "rows": rows,
                    "row_count": len(rows),
                    "retry_attempted": True,
                }

            except ProgrammingError as second_error:

                if not self.is_correctable_error(second_error):
                    raise

                return {
                    "success": False,
                    "sql": validated_corrected_sql,
                    "explanation": (
                        "I couldn't execute the query successfully "
                        "after one correction attempt."
                    ),
                    "rows": [],
                    "row_count": 0,
                    "retry_attempted": True,
                }

    CORRECTABLE_SQLSTATES = {
        "42601",  # Syntax error
        "42703",  # Undefined column
        "42P01",  # Undefined table
        "42803",  # Grouping error
        "42804",  # Datatype mismatch
        "42883",  # Undefined function/operator
        "42P18",  # Indeterminate datatype
    }

    @classmethod
    def is_correctable_error(cls, error: ProgrammingError) -> bool:
        original = error.orig
        sqlstate = (
            getattr(original, "sqlstate", None)
            or getattr(original, "pgcode", None)
        )
        return sqlstate in cls.CORRECTABLE_SQLSTATES
