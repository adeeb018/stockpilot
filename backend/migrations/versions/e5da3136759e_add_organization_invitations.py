
"""add organization invitations

Revision ID: e5da3136759e
Revises: a7c9e2f1b640
"""

import sqlalchemy as sa
from alembic import op


revision = "e5da3136759e"
down_revision = "a7c9e2f1b640"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "organization_invitations",

        sa.Column(
            "id",
            sa.Uuid(as_uuid=True),
            primary_key=True,
            nullable=False,
        ),

        sa.Column(
            "organization_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey(
                "organizations.id",
                ondelete="CASCADE",
            ),
            nullable=False,
        ),

        sa.Column(
            "email",
            sa.String(255),
            nullable=False,
        ),

        sa.Column(
            "role_id",
            sa.Uuid(as_uuid=True),
            nullable=False,
        ),

        sa.Column(
            "invited_by_user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),

        sa.Column(
            "token_hash",
            sa.String(64),
            nullable=False,
        ),

        sa.Column(
            "expires_at",
            sa.DateTime(timezone=True),
            nullable=False,
        ),

        sa.Column(
            "accepted_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        sa.Column(
            "revoked_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),

        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),

        sa.ForeignKeyConstraint(
            ["organization_id", "role_id"],
            ["roles.organization_id", "roles.id"],
            ondelete="RESTRICT",
            name="fk_invitations_org_role",
        ),

        sa.UniqueConstraint(
            "token_hash",
            name="uq_org_invitations_token_hash",
        ),
    )

    op.create_index(
        "uq_org_invitations_pending_email",
        "organization_invitations",
        ["organization_id", "email"],
        unique=True,
        postgresql_where=sa.text(
            "accepted_at IS NULL AND revoked_at IS NULL"
        ),
    )

    op.create_index(
        "ix_org_invitations_expires_at",
        "organization_invitations",
        ["expires_at"],
    )

    # Enable tenant isolation.
    op.execute(
        "ALTER TABLE organization_invitations "
        "ENABLE ROW LEVEL SECURITY"
    )

    op.execute(
        "ALTER TABLE organization_invitations "
        "FORCE ROW LEVEL SECURITY"
    )

    op.execute("""
        CREATE POLICY organization_invitations_tenant_isolation
        ON organization_invitations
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
    op.drop_table("organization_invitations")

