"""Persist the last accepted MFA TOTP counter to prevent replay.

Revision ID: f1a2b3c4d5e6
Revises: d7e8f9a0b1c2
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, None] = "d7e8f9a0b1c2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("mfa_last_counter", sa.Integer(), nullable=True))


def downgrade() -> None:
    raise RuntimeError(
        "Downgrade would discard MFA replay protection state. Restore a verified "
        "backup or apply a reviewed forward migration."
    )
