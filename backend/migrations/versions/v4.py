"""Keep replay snapshots within the lifetime of their traffic record."""

from alembic import op

revision = "v4"
down_revision = "v3"


def upgrade():
    op.execute("""DELETE FROM results WHERE job IS NULL AND NOT EXISTS
        (SELECT 1 FROM traffic t WHERE t.id=results.id AND t.p=results.p)""")
    op.execute("""CREATE TRIGGER delete_replay AFTER DELETE ON traffic
        BEGIN DELETE FROM results WHERE job IS NULL AND p=old.p AND id=old.id; END""")


def downgrade():
    op.execute("DROP TRIGGER delete_replay")
