"""drop balance checks

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-29 12:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # AUTO_CREATE_TABLES setups may never have had the table.
    if "balance_checks" in sa.inspect(op.get_bind()).get_table_names():
        op.drop_table("balance_checks")


def downgrade() -> None:
    op.create_table(
        "balance_checks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("balance_checks", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_balance_checks_created_at"), ["created_at"], unique=False
        )
