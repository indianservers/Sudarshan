from alembic import op

revision = "v13"
down_revision = "v12"
tables = {
    "ops_workers": "state text, heartbeat integer, secret text",
    "ops_schedule": "owner text, due integer, payload text, state text, job text, reason text",
    "ops_read": "member text,event text,unique(p,member,event)",
    "ops_lessons": "member text,lesson integer,passed integer,choice integer",
}


def upgrade():
    for table, cols in tables.items():
        op.execute(
            f"create table {table}(id text primary key,p text not null references projects on delete cascade,t integer not null,{cols})"
        )
        op.execute(f"create index {table}_project on {table}(p,t)")


def downgrade():
    for table in reversed(tables):
        op.execute("drop table " + table)
