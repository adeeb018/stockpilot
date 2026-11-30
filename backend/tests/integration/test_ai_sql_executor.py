
import asyncio
from uuid import UUID

from app.ai.sql.database import create_ai_database_engine
from app.ai.sql.sql_executor import SQLExecutor


async def main():
    engine = create_ai_database_engine()
    executor = SQLExecutor(engine)

    organization_a = UUID("5963de87-d018-427c-9773-cca437fb62c1")
    organization_b = UUID("7d65abe4-f232-45ef-9a47-3c0c1c0d50ae")

    query = """
        SELECT id, organization_id, name
        FROM products
        ORDER BY name
        LIMIT 100
    """

    try:
        rows_a = await executor.execute(
            query,
            organization_a,
        )

        rows_b = await executor.execute(
            query,
            organization_b,
        )

        # Organization A must never receive Organization B's records.
        assert all(
            row["organization_id"] == organization_a
            for row in rows_a
        )

        assert all(
            row["organization_id"] == organization_b
            for row in rows_b
        )

        print("Organization A rows:", len(rows_a))
        print("Organization B rows:", len(rows_b))
        print("RLS isolation checks passed.")

    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
