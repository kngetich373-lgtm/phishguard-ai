"""Add the fourth phishing verdict to PostgreSQL enum types.

Revision ID: d7e8f9a0b1c2
Revises: c9d1e2f3a4b5
"""
from typing import Sequence, Union

from alembic import op


revision: str = "d7e8f9a0b1c2"
down_revision: Union[str, None] = "c9d1e2f3a4b5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TYPE verdict ADD VALUE IF NOT EXISTS 'VERY_MALICIOUS'")


def downgrade() -> None:
    raise RuntimeError(
        "PostgreSQL enum values cannot be safely removed while rows may use them. "
        "Restore a verified backup or apply a reviewed forward migration."
    )
