"""Add team ownership to scan records.

Revision ID: b72e9a4c1f30
Revises: e60d19a4c73b
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b72e9a4c1f30"
down_revision: Union[str, None] = "e60d19a4c73b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("scans", sa.Column("team_id", sa.String(), nullable=True))
    op.create_foreign_key(
        "fk_scans_team_id_teams",
        "scans",
        "teams",
        ["team_id"],
        ["id"],
    )
    op.create_index("ix_scans_team_id", "scans", ["team_id"], unique=False)


def downgrade() -> None:
    raise RuntimeError(
        "Downgrade would discard team ownership metadata. Restore a verified "
        "backup or apply a reviewed forward migration instead."
    )
