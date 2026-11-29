
"""add tenant row level security policies

Revision ID: a7c9e2f1b640
Revises: 51002c9bbac4
"""

from alembic import op

from app.db.tenant_context import (
    RLS_DOWNGRADE_STATEMENTS,
    RLS_UPGRADE_STATEMENTS,
)


revision = "a7c9e2f1b640"
down_revision = "51002c9bbac4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for statement in RLS_UPGRADE_STATEMENTS:
        op.execute(statement)


def downgrade() -> None:
    for statement in RLS_DOWNGRADE_STATEMENTS:
        op.execute(statement)
