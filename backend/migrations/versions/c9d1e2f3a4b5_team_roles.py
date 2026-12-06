"""Add explicit team-scoped membership roles.

Revision ID: c9d1e2f3a4b5
Revises: b72e9a4c1f30
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c9d1e2f3a4b5"
down_revision: Union[str, None] = "b72e9a4c1f30"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("team_role", sa.String(length=16), nullable=True))
    op.execute(
        sa.text(
            "UPDATE users SET team_role = CASE "
            "WHEN team_id IS NULL THEN NULL "
            "WHEN is_admin = 1 THEN 'owner' "
            "ELSE 'analyst' END"
        )
    )
    op.create_index("ix_users_team_role", "users", ["team_role"], unique=False)


def downgrade() -> None:
    raise RuntimeError(
        "Downgrade would discard explicit team roles. Restore a verified backup "
        "or apply a reviewed forward migration instead."
    )
