"""Add passwordless auth, distributed rate limits, and AI usage tracking tables."""

import sqlalchemy as sa
from sqlalchemy import inspect

from alembic import context, op

revision = "a4c9e2d1b708"
down_revision = "8f7c2f5a9e31"
branch_labels = None
depends_on = None


def upgrade() -> None:
    existing_tables = set()
    existing_user_cols = set()
    if not context.is_offline_mode():
        inspector = inspect(op.get_bind())
        existing_tables = set(inspector.get_table_names())
        if "users" in existing_tables:
            existing_user_cols = {col["name"] for col in inspector.get_columns("users")}

    op.alter_column("users", "password_hash", existing_type=sa.Text(), nullable=True)
    if "email_verified_at" not in existing_user_cols:
        op.add_column("users", sa.Column("email_verified_at", sa.Text(), nullable=True))
    if "avatar_url" not in existing_user_cols:
        op.add_column("users", sa.Column("avatar_url", sa.Text(), nullable=True))
    if "onboarding_completed" not in existing_user_cols:
        op.add_column(
            "users",
            sa.Column("onboarding_completed", sa.Boolean(), server_default="false", nullable=False),
        )
    if "updated_at" not in existing_user_cols:
        op.add_column("users", sa.Column("updated_at", sa.Text(), nullable=True))

    if "oauth_accounts" not in existing_tables:
        op.create_table(
            "oauth_accounts",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("provider", sa.Text(), nullable=False),
            sa.Column("provider_account_id", sa.Text(), nullable=False),
            sa.Column("created_at", sa.Text(), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint(
                "provider", "provider_account_id", name="uq_oauth_accounts_provider_id"
            ),
        )
        op.create_index("idx_oauth_accounts_user", "oauth_accounts", ["user_id"], unique=False)

    if "verification_tokens" not in existing_tables:
        op.create_table(
            "verification_tokens",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("identifier", sa.Text(), nullable=False),
            sa.Column("token_hash", sa.Text(), nullable=False),
            sa.Column("expires_at", sa.Text(), nullable=False),
            sa.Column("created_at", sa.Text(), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("token_hash"),
        )
        op.create_index(
            "idx_verification_tokens_identifier",
            "verification_tokens",
            ["identifier"],
            unique=False,
        )

    if "rate_limit_buckets" not in existing_tables:
        op.create_table(
            "rate_limit_buckets",
            sa.Column("bucket_key", sa.Text(), nullable=False),
            sa.Column("count", sa.Integer(), nullable=False),
            sa.Column("expires_at", sa.Integer(), nullable=False),
            sa.PrimaryKeyConstraint("bucket_key"),
        )
        op.create_index(
            "idx_rate_limit_buckets_expires",
            "rate_limit_buckets",
            ["expires_at"],
            unique=False,
        )

    if "ai_concurrency_leases" not in existing_tables:
        op.create_table(
            "ai_concurrency_leases",
            sa.Column("lease_id", sa.Text(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("expires_at", sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("lease_id"),
        )
        op.create_index(
            "idx_ai_concurrency_user_exp",
            "ai_concurrency_leases",
            ["user_id", "expires_at"],
            unique=False,
        )

    if "ai_usage_daily" not in existing_tables:
        op.create_table(
            "ai_usage_daily",
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("usage_date", sa.Text(), nullable=False),
            sa.Column("request_count", sa.Integer(), server_default="0", nullable=False),
            sa.Column("prompt_tokens", sa.Integer(), server_default="0", nullable=False),
            sa.Column("completion_tokens", sa.Integer(), server_default="0", nullable=False),
            sa.Column("total_tokens", sa.Integer(), server_default="0", nullable=False),
            sa.Column("updated_at", sa.Text(), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("user_id", "usage_date"),
        )


def downgrade() -> None:
    bind = op.get_bind()
    for table in (
        "ai_usage_daily",
        "ai_concurrency_leases",
        "rate_limit_buckets",
        "verification_tokens",
        "oauth_accounts",
    ):
        if bind.execute(sa.text(f'SELECT 1 FROM "{table}" LIMIT 1')).first() is not None:
            raise RuntimeError(f"Refusing to drop populated table: {table}.")

    op.drop_table("ai_usage_daily")
    op.drop_index("idx_ai_concurrency_user_exp", table_name="ai_concurrency_leases")
    op.drop_table("ai_concurrency_leases")
    op.drop_index("idx_rate_limit_buckets_expires", table_name="rate_limit_buckets")
    op.drop_table("rate_limit_buckets")
    op.drop_index("idx_verification_tokens_identifier", table_name="verification_tokens")
    op.drop_table("verification_tokens")
    op.drop_index("idx_oauth_accounts_user", table_name="oauth_accounts")
    op.drop_table("oauth_accounts")

    op.drop_column("users", "updated_at")
    op.drop_column("users", "onboarding_completed")
    op.drop_column("users", "avatar_url")
    op.drop_column("users", "email_verified_at")
