
"""add AI conversations and messages

Revision ID: 25630fd08278
Revises: e5da3136759e
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision = "25630fd08278"
down_revision = "e5da3136759e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "conversations",
        sa.Column(
            "id",
            sa.Uuid(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),
        sa.Column(
            "organization_id",
            sa.Uuid(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "title",
            sa.String(200),
            nullable=True,
        ),
        sa.Column(
            "summary",
            sa.Text(),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "organization_id",
            "id",
            name="uq_conversations_org_id",
        ),
        sa.ForeignKeyConstraint(
            ["organization_id", "user_id"],
            [
                "organization_members.organization_id",
                "organization_members.user_id",
            ],
            ondelete="CASCADE",
            name="fk_conversations_org_user",
        ),
    )

    op.create_index(
        "ix_conversations_org_user_updated_at",
        "conversations",
        ["organization_id", "user_id", "updated_at"],
    )

    op.create_table(
        "messages",
        sa.Column(
            "id",
            sa.Uuid(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),
        sa.Column(
            "organization_id",
            sa.Uuid(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "conversation_id",
            sa.Uuid(as_uuid=True),
            nullable=False,
        ),
        sa.Column(
            "role",
            sa.String(20),
            nullable=False,
        ),
        sa.Column(
            "content",
            sa.Text(),
            nullable=False,
        ),
        sa.Column(
            "metadata",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "role IN ('user', 'assistant', 'tool')",
            name="ck_messages_valid_role",
        ),
        sa.ForeignKeyConstraint(
            ["organization_id", "conversation_id"],
            ["conversations.organization_id", "conversations.id"],
            ondelete="CASCADE",
            name="fk_messages_org_conversation",
        ),
    )

    op.create_index(
        "ix_messages_org_conversation_created_at",
        "messages",
        ["organization_id", "conversation_id", "created_at"],
    )

    # Enable tenant isolation for conversations.
    op.execute(
        "ALTER TABLE conversations ENABLE ROW LEVEL SECURITY"
    )
    op.execute(
        "ALTER TABLE conversations FORCE ROW LEVEL SECURITY"
    )

    op.execute("""
        CREATE POLICY conversations_tenant_isolation
        ON conversations
        USING (
            organization_id =
            NULLIF(
                current_setting('app.current_organization_id', true),
                ''
            )::uuid
        )
        WITH CHECK (
            organization_id =
            NULLIF(
                current_setting('app.current_organization_id', true),
                ''
            )::uuid
        )
    """)

    # Enable tenant isolation for messages.
    op.execute(
        "ALTER TABLE messages ENABLE ROW LEVEL SECURITY"
    )
    op.execute(
        "ALTER TABLE messages FORCE ROW LEVEL SECURITY"
    )

    op.execute("""
        CREATE POLICY messages_tenant_isolation
        ON messages
        USING (
            organization_id =
            NULLIF(
                current_setting('app.current_organization_id', true),
                ''
            )::uuid
        )
        WITH CHECK (
            organization_id =
            NULLIF(
                current_setting('app.current_organization_id', true),
                ''
            )::uuid
        )
    """)


def downgrade() -> None:
    op.execute(
        "DROP POLICY IF EXISTS messages_tenant_isolation ON messages"
    )
    op.execute(
        "DROP POLICY IF EXISTS conversations_tenant_isolation ON conversations"
    )

    op.drop_index(
        "ix_messages_org_conversation_created_at",
        table_name="messages",
    )
    op.drop_table("messages")

    op.drop_index(
        "ix_conversations_org_user_updated_at",
        table_name="conversations",
    )
    op.drop_table("conversations")
