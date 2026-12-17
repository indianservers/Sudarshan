from alembic import op

revision = "v2"
down_revision = "v1"


def upgrade():
    op.execute(
        "create table retention(p text primary key references projects on delete cascade,days integer not null)"
    )
    op.execute("create index audit_project on audit(p)")


def downgrade():
    op.execute("drop index audit_project")
    op.execute("drop table retention")
