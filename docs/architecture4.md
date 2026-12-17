# Divya Astra architecture

The React workspace appends pages 52–71 to the existing registry. Alt+A opens a resizable panel in the current project. Escape closes it. Ctrl+K and the workbench selector reach all screens. Existing project authentication and loopback origin checks protect /api. MCP clients use distinct scoped credentials on /mcp/{project}.

## Data paths

~~~mermaid
flowchart TD
  UI[Project workspace] --> Preview[Scoped context preview]
  Store[(SQLite project data)] --> Preview
  Library[Reviewed local documents] --> Index[Project vector index]
  Index --> Preview
  Preview --> Check[One-use approval and policy check]
  Check --> Offline[Deterministic guidance]
  Check --> Local[Trusted local runtime]
  Check --> Cloud[Approved minimized cloud request]
  Local --> Validate[Schema and reference checks]
  Cloud --> Validate
  Validate --> Conversation[Local history and source links]
  Offline --> Conversation
  Store --> ML[Authorized local evaluation]
  ML --> Queue[Review queue]
  Store --> Draft[Deterministic report and reviewer notes]
  Client[Scoped MCP client] --> Gateway[Read-only gateway]
  Gateway --> Store
~~~

### Copilot

The assistant reads at most two explicitly selected HTTP records, up to two eligible assessment summaries, one selected finding or up to three prioritized findings, and up to two matching approved excerpts. It excludes raw requests, response bodies, arbitrary headers, credentials, private source, free-form reviewer notes, custom rules and prior conversation text. Scope is checked on the server. A request preview produces a two-minute, single-use ticket bound to the project, conversation, selected provider and prepared data. Restart invalidates outstanding tickets. The signature is a local consistency check. It cannot prove legal authorization.

Cloud sharing starts disabled. Cloud requests use a predefined task derived from the question and minimized facts. No hostnames, paths, document excerpts, original question text or project identifiers enter the cloud prompt. A project policy and a separate affirmative request approval are required. A fixed provider test has its own approval. Cloud adapters never receive tools. There is no automatic provider failover. See [model settings](providers4.md).

The default offline path uses rule descriptions, stored counts and static remediation. Its streamed output does not require an LLM. For a selected model the server consumes streamed output, reports progress, then checks the completed JSON against four text fields and a nonempty list of valid evidence positions. Invalid output is discarded. This protects the structure and citation range. It cannot verify truth or prevent every malicious instruction from influencing a model. Review the cited records. The product does not delegate actions or change finding state based on a generated answer.

### Knowledge and deletion

The default encoder hashes normalized lexical tokens and scores sparse unit vectors by dot product. It supports offline lookup without downloads. Documents are versioned within named collections. Only the newest approved version is eligible. A newer private version blocks retrieval of older revisions. Verification older than 365 days is flagged. Input is limited to 28,000 characters per document and 60 versions per project. Each version is indexed in 720-character chunks. Reindex after changing encoder. The optional backend uses an operator-provided trusted Sentence Transformers installation, absolute local model directory SUD_SENTENCE_MODEL with model.safetensors, and immutable revision label SUD_SENTENCE_VERSION. It requests local files only, uses CPU batches of eight and disables remote code. Treat all installed model packages as trusted software. No model weights or optional neural-runtime packages are bundled. Invalid configuration fails closed. See the [Sentence Transformers API](https://sbert.net/docs/package_reference/sentence_transformer/model.html).

Deleting a conversation cascades to messages and references. Deleting documents removes their chunks and vectors. Delete both collections and conversations to remove derived excerpts. Removal is logical database deletion. Existing exports, audit counts, backups and previously submitted model requests require separate retention controls. The current operator has access to all projects. A project boundary does not confer tenant isolation.

### Phase 5 integration interfaces

| Authenticated route under /api/{project} | Contract |
|---|---|
| GET astra | Provider choices, scoped source metadata, thread, library and draft indexes |
| POST astra/preview then POST astra/ask | Selected context, one-time token, NDJSON output or error, final thread reference |
| GET astra/thread/{id} | Latest 50 messages with project-local source references |
| POST astra/library, GET astra/search?q=… | Document indexing, scored approved excerpts and measured search time |
| DELETE astra/thread/all or astra/library/all | Independent project deletion operations |
| GET analytics and POST analytics/search | Review state and bounded search results |
| GET providers4 | Provider settings, project policy and usage metadata |
| GET ext | Local registry, grants, reviewed workflows and limited developer draft data |
| POST astra/draft then GET astra/draft/{id} | Save deterministic text plus editable analyst notes and read a scoped snapshot for future renderers |

The Phase 3 JSON report remains the canonical machine-readable assessment snapshot. Future PDF or DOCX rendering should keep its metrics separate from analyst commentary. Do not accept generated severity counts. No billing, deployment orchestration or external publishing is enabled.

### Storage and rollback

The Alembic chain adds v7 analytics baselines and decisions, v8 extension grants, executions and MCP sessions, v9 global and project model controls and usage, and v10 threads, messages, references, collections, chunks, vectors and drafts. Some settings and metric snapshots are JSON columns. There is no complete normalized enterprise schema. Back up the database with the service stopped. Downgrading to v6 drops all Phase 4 records. The automated round trip uses a disposable database. See [analytics](analytics4.md) and [extensions](ext4.md).
