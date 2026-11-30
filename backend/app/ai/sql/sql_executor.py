
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.ai.sql.sql_validator import SQLValidator


class SQLExecutor:

    def __init__(
        self,
        engine: AsyncEngine,
        validator: SQLValidator | None = None,
    ):
        self.engine = engine
        self.validator = validator or SQLValidator()

    async def execute(
        self,
        sql: str,
        organization_id: UUID,
    ) -> list[dict]:

        # Validate before execution.
        validated_sql = self.validator.validate(sql)

        async with self.engine.connect() as connection:

            async with connection.begin():

                # Establish tenant context using trusted backend code.
                await connection.execute(
                    text("""
                        SELECT set_config(
                            'app.current_organization_id',
                            :organization_id,
                            true
                        )
                    """),
                    {
                        "organization_id": str(organization_id)
                    },
                )

                # Execute only the validated query.
                result = await connection.exec_driver_sql(
                    validated_sql
                )

                rows = result.mappings().all()

                return [
                    dict(row)
                    for row in rows
                ]
