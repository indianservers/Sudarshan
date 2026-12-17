"""Divya Astra conversations, retrieval and report drafts."""

from alembic import op

revision = "v10"
down_revision = "v9"

tables = {
    "astra_threads": "title text not null",
    "astra_messages": "thread text references astra_threads on delete cascade, question text, answer text, provider text, latency integer, first_ms integer",
    "astra_refs": "message text references astra_messages on delete cascade, kind text, source text",
    "astra_collections": "name text, unique(p,name)",
    "astra_documents": "collection text references astra_collections on delete cascade, title text, source text, license text, verified text, approved integer, version integer, unique(p,collection,title,version)",
    "astra_chunks": "document text references astra_documents on delete cascade, ordinal integer, content text",
    "astra_vectors": "chunk text unique references astra_chunks on delete cascade, model text, vector text",
    "astra_reports": "kind text, content text, snapshot text",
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
