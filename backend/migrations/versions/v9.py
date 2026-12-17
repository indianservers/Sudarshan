"""Divya Astra provider and usage metadata. No prompts or credential values."""

from alembic import op

revision = "v9"
down_revision = "v8"
tables = {
    "da_policy": "p text primary key references projects on delete cascade, enabled integer, cloud integer",
    "da_provider": "id text primary key,p text references projects on delete cascade, vendor text, unique(p,vendor)",
    "da_model": "provider text primary key references da_provider on delete cascade, model text",
    "da_config": "provider text primary key references da_provider on delete cascade, config text",
    "da_execution": "id text primary key,p text references projects on delete cascade,t integer, vendor text, model text, status text, latency integer, first_token integer",
    "da_usage": "execution text primary key references da_execution on delete cascade, input integer, output integer, estimate real, priced text",
}


def upgrade():
    op.execute(
        "create table da_global(id integer primary key check(id=1),enabled integer)"
    )
    op.execute("insert into da_global values(1,1)")
    for name, fields in tables.items():
        op.execute(f"create table {name} ({fields})")
    op.execute("create index da_history on da_execution(p,t desc)")


def downgrade():
    for name in reversed(tables):
        op.execute("drop table " + name)
    op.execute("drop table da_global")
