
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession

from sqlalchemy import event, text
from sqlalchemy.orm import Session

TENANT_SETTING = "app.current_organization_id"


# Tables with organization_id directly.
_DIRECT_TENANT_TABLES = (
    "organizations",
    "organization_members",
    "roles",
    "auth_sessions",
    "categories",
    "products",
    "warehouses",
    "inventory_balances",
    "inventory_movements",
    "stock_reservations",
    "orders",
    "order_items",
)



def _direct_policy_statements(table: str) -> list[str]:
    expression = (
        "id = NULLIF(current_setting("
        "'app.current_organization_id', true), '')::uuid"
        if table == "organizations"
        else
        "organization_id = NULLIF(current_setting("
        "'app.current_organization_id', true), '')::uuid"
    )

    return [
        f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY",
        f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY",
        f"DROP POLICY IF EXISTS tenant_isolation ON {table}",
        f"""
        CREATE POLICY tenant_isolation ON {table}
        USING ({expression})
        WITH CHECK ({expression})
        """,
    ]


RLS_UPGRADE_STATEMENTS = []

for table in _DIRECT_TENANT_TABLES:
    RLS_UPGRADE_STATEMENTS.extend(
        _direct_policy_statements(table)
    )

RLS_UPGRADE_STATEMENTS.extend([
    "ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY",
    "ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY",
    "DROP POLICY IF EXISTS tenant_isolation ON role_permissions",
    """
    CREATE POLICY tenant_isolation ON role_permissions
    USING (
        EXISTS (
            SELECT 1
            FROM roles
            WHERE roles.id = role_permissions.role_id
              AND roles.organization_id =
                  NULLIF(current_setting(
                      'app.current_organization_id', true
                  ), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM roles
            WHERE roles.id = role_permissions.role_id
              AND roles.organization_id =
                  NULLIF(current_setting(
                      'app.current_organization_id', true
                  ), '')::uuid
        )
    )
    """,
    "ALTER TABLE warehouse_locations ENABLE ROW LEVEL SECURITY",
    "ALTER TABLE warehouse_locations FORCE ROW LEVEL SECURITY",
    "DROP POLICY IF EXISTS tenant_isolation ON warehouse_locations",
    """
    CREATE POLICY tenant_isolation ON warehouse_locations
    USING (
        EXISTS (
            SELECT 1
            FROM warehouses
            WHERE warehouses.id = warehouse_locations.warehouse_id
              AND warehouses.organization_id =
                  NULLIF(current_setting(
                      'app.current_organization_id', true
                  ), '')::uuid
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM warehouses
            WHERE warehouses.id = warehouse_locations.warehouse_id
              AND warehouses.organization_id =
                  NULLIF(current_setting(
                      'app.current_organization_id', true
                  ), '')::uuid
        )
    )
    """,
])


RLS_DOWNGRADE_STATEMENTS = []

for table in (
    *_DIRECT_TENANT_TABLES,
    "role_permissions",
    "warehouse_locations",
):
    RLS_DOWNGRADE_STATEMENTS.extend([
        f"DROP POLICY IF EXISTS tenant_isolation ON {table}",
        f"ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY",
        f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY",
    ])


async def apply_rls_policies(connection: AsyncConnection) -> None:
    for statement in RLS_UPGRADE_STATEMENTS:
        await connection.execute(text(statement))


async def set_tenant_context(
    session: AsyncSession,
    organization_id: UUID,
) -> None:
    """Set the tenant context for the current transaction.

    The context is transaction-local and is reapplied to subsequent
    transactions by the after_begin event listener.
    """
    existing_org_id = session.info.get("organization_id")

    if (
        existing_org_id is not None
        and existing_org_id != organization_id
        and session.in_transaction()
    ):
        raise RuntimeError(
            "Cannot change tenant context during an active transaction."
        )

    session.info["organization_id"] = organization_id

    await session.execute(
        text(
            """
            SELECT set_config(
                'app.current_organization_id',
                :organization_id,
                true
            )
            """
        ),
        {"organization_id": str(organization_id)},
    )


@event.listens_for(Session, "after_begin")
def apply_tenant_context_after_begin(
    session: Session,
    transaction,
    connection,
) -> None:
    """
    Reapply tenant context whenever a new transaction begins.

    This handles both COMMIT and ROLLBACK because transaction-local
    PostgreSQL settings are cleared when either transaction ends.
    """
    organization_id = session.info.get("organization_id")

    if organization_id is None:
        return

    connection.execute(
        text(
            """
            SELECT set_config(
                'app.current_organization_id',
                :organization_id,
                true
            )
            """
        ),
        {"organization_id": str(organization_id)},
    )