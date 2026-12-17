from alembic import op

revision = "v12"
down_revision = "v11"
tables = ["reports5", "controls5", "gates5"]


def upgrade():
    for table in tables:
        op.execute(
            f"create table {table}(id text primary key,p text not null references projects on delete cascade,t integer,version integer,data text not null)"
        )
        op.execute(f"create index {table}_project on {table}(p,t)")


def downgrade():
    for table in reversed(tables):
        op.execute(f"drop table {table}")
