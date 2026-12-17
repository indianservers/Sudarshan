from alembic import op

revision = "v7"
down_revision = "v6"


def upgrade():
    for table, cols in [
        ("anomaly_models", "config text,scope text,metrics text"),
        (
            "anomaly_baselines",
            "model text unique references anomaly_models on delete cascade,data text",
        ),
        (
            "anomaly_observations",
            "model text references anomaly_models on delete cascade,source text references traffic on delete cascade,reason text",
        ),
        ("analytics_reviews", "source text,decision text,kind text"),
    ]:
        op.execute(
            f"create table {table}(id text primary key,p text not null references projects on delete cascade,t integer,{cols})"
        )
        op.execute(f"create index {table}_project on {table}(p,t)")


def downgrade():
    for table in (
        "analytics_reviews",
        "anomaly_observations",
        "anomaly_baselines",
        "anomaly_models",
    ):
        op.execute("drop table " + table)
