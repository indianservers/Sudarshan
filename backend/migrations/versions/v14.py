from alembic import op

revision = "v14"
down_revision = "v13"


def upgrade():
    op.execute("create table post_summary (id text primary key references traffic on delete cascade, numeric_id integer not null check(numeric_id in (0,1)))")


def downgrade():
    op.execute("drop table post_summary")
