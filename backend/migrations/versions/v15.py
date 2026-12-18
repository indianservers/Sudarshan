from alembic import op

revision = "v15"
down_revision = "v14"


def upgrade():
    op.execute(
        "create table policy_reviews(id text primary key, p text not null references projects on delete cascade, created integer not null, title text not null, data text not null)"
    )
    op.execute("create index policy_reviews_project on policy_reviews(p,created)")


def downgrade():
    op.execute("drop table policy_reviews")
