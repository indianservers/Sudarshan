"""Local enterprise memberships and collaboration."""

from alembic import op

revision = "v11"
down_revision = "v10"

tables = {
    "organizations": "name text not null unique,brand text not null",
    "business_units": "org text references organizations on delete cascade,name text,unique(org,name)",
    "workspaces": "unit text references business_units on delete cascade,name text,archived integer default 0,unique(unit,name)",
    "project_spaces": "workspace text references workspaces on delete cascade,p text unique references projects on delete cascade",
    "members": "org text references organizations on delete cascade,login text unique,role text,password text,team text,active integer default 1",
    "local_sessions": "member text references members on delete cascade,digest text unique,expires integer",
    "service_keys": "p text references projects on delete cascade,name text,digest text unique,expires integer,permission text",
    "case_tasks": "p text references projects on delete cascade,finding text unique references documents on delete cascade,version integer,data text",
    "case_events": "p text references projects on delete cascade,finding text references documents on delete cascade,author text,data text",
}


def upgrade():
    for name, fields in tables.items():
        op.execute(
            f"create table {name}(id text primary key,t integer not null,{fields})"
        )
    op.execute("create index cases_project on case_events(p,t)")
    op.execute("create index traffic_by_project on traffic(p,t desc)")
    op.execute("create index documents_by_kind on documents(p,kind,t desc)")


def downgrade():
    op.execute("drop index documents_by_kind")
    op.execute("drop index traffic_by_project")
    for name in reversed(tables):
        op.execute(f"drop table {name}")
