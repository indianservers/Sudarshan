"""Sanitized policy metadata for imported HTTP records."""

from alembic import op

revision = "v6"
down_revision = "v5"


def upgrade():
    op.execute(
        "create table observation_metadata (id text primary key references traffic on delete cascade, data text not null)"
    )


def downgrade():
    op.execute("drop table observation_metadata")
