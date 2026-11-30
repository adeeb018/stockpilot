import asyncio
from uuid import UUID

from app.ai.sql.database import get_ai_database_engine
from app.ai.sql.query_service import SQLQueryService


async def main():
    organization_id = UUID(input("Enter organization ID: "))

    service = SQLQueryService(
        engine=get_ai_database_engine()
    )

    questions = [
        "Show the first 10 products with their available stock.",
        "Which warehouses have the highest total available stock?",
        "Show the total number of products in each category.",
    ]

    for question in questions:
        print("\n" + "=" * 70)
        print("QUESTION:", question)

        result = await service.execute(
            question=question,
            organization_id=organization_id,
        )

        print("\nSUCCESS:", result["success"])
        print("GENERATED SQL:", result["sql"])
        print("EXPLANATION:", result["explanation"])
        print("ROW COUNT:", result["row_count"])
        print("ROWS:", result["rows"])


if __name__ == "__main__":
    asyncio.run(main())