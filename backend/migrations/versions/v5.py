"""Offline assessment records. Findings and evidence reuse project documents."""

from alembic import op

revision = "v5"
down_revision = "v4"
tables = {
    "assessment_settings": "kind text, name text, version integer, data text, unique(p,kind,name,version)",
    "assessments": "state text, plan text, finished integer, reason text",
    "assessed_resources": "run text references assessments on delete cascade, data text",
    "assessment_events": "run text references assessments on delete cascade, message text",
    "finding_keys": "fingerprint text, document text references documents on delete cascade, unique(p,fingerprint)",
    "finding_history": "document text references documents on delete cascade, run text, data text",
}


def upgrade():
    for table, cols in tables.items():
        op.execute(
            f"create table {table}(id text primary key,p text not null references projects on delete cascade,t integer not null,{cols})"
        )
        op.execute(f"create index {table}_project on {table}(p,t desc)")
    op.execute("create index resource_run on assessed_resources(run)")
    op.execute("create index finding_timeline on finding_history(document)")


def downgrade():
    for table in reversed(tables):
        op.execute("drop table " + table)
