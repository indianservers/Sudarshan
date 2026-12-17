"""Project extension grants, executions and gateway."""

from alembic import op

revision = "v8"
down_revision = "v7"
tables = {
    "extension_grants": "name text, digest text, enabled integer, unique(p,name)",
    "extension_activity": "name text, ms real, result text",
    "gateway_clients": "name text",
    "gateway_sessions": "client text references gateway_clients on delete cascade, digest text unique, expires integer, revoked integer, window integer, uses integer",
    "gateway_permissions": "client text references gateway_clients on delete cascade, tool text",
    "review_flows": "steps text, outcome text",
    "developer_drafts": "system text, location text, finding text",
}


def upgrade():
    for table, cols in tables.items():
        op.execute(
            f"create table {table}(id text primary key,p text not null references projects on delete cascade,t integer,{cols})"
        )
        op.execute(f"create index {table}_project on {table}(p,t)")


def downgrade():
    for table in reversed(tables):
        op.execute(f"drop table {table}")
