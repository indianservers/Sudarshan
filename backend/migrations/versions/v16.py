from alembic import op

revision = "v16"
down_revision = "v15"


def upgrade():
    op.execute("alter table policy_reviews add column site text")
    op.execute("create index policy_reviews_site on policy_reviews(p,site,created)")


def downgrade():
    op.execute("drop index policy_reviews_site")
    op.execute("alter table policy_reviews drop column site")
