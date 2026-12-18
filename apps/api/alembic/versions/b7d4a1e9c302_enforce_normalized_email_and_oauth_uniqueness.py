"""Enforce normalized unique emails and single OAuth link per provider per user."""

import sqlalchemy as sa
from sqlalchemy import inspect

from alembic import context, op

revision = "b7d4a1e9c302"
down_revision = "a4c9e2d1b708"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        bind = op.get_bind()
        duplicate_email = bind.execute(
            sa.text(
                "SELECT lower(btrim(email)) AS norm_email"
                " FROM users"
                " GROUP BY lower(btrim(email))"
                " HAVING COUNT(*) > 1"
                " LIMIT 1"
            )
        ).first()
        if duplicate_email is not None:
            raise RuntimeError(
                "Cannot enforce normalized unique email constraint: duplicate normalized emails exist."
            )

        bind.execute(
            sa.text(
                "UPDATE users"
                " SET email = lower(btrim(email))"
                " WHERE email <> lower(btrim(email))"
            )
        )

        inspector = inspect(bind)
        existing_indexes = {idx["name"] for idx in inspector.get_indexes("users")}
        existing_checks = {
            ck["name"] for ck in inspector.get_check_constraints("users") if ck.get("name")
        }
        existing_oauth_uqs = {
            uq["name"]
            for uq in inspector.get_unique_constraints("oauth_accounts")
            if uq.get("name")
        }
    else:
        existing_indexes = set()
        existing_checks = set()
        existing_oauth_uqs = set()

    if "uq_users_email_normalized" not in existing_indexes:
        op.execute(
            sa.text(
                "CREATE UNIQUE INDEX uq_users_email_normalized ON users (lower(btrim(email)))"
            )
        )

    if "ck_users_email_normalized" not in existing_checks:
        op.create_check_constraint(
            "ck_users_email_normalized",
            "users",
            "email = lower(btrim(email))",
        )

    if "uq_oauth_accounts_user_provider" not in existing_oauth_uqs:
        op.create_unique_constraint(
            "uq_oauth_accounts_user_provider",
            "oauth_accounts",
            ["user_id", "provider"],
        )


def downgrade() -> None:
    op.drop_constraint("uq_oauth_accounts_user_provider", "oauth_accounts", type_="unique")
    op.drop_constraint("ck_users_email_normalized", "users", type_="check")
    op.execute(sa.text("DROP INDEX IF EXISTS uq_users_email_normalized"))
