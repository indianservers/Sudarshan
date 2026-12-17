# Phase 4 · Divya Astra AI

**Status — implemented preview with open acceptance items. Production release remains blocked.** The repository now has 72 registered screens. This change adds 20 workspaces with offline evidence review, statistical analysis, optional model connections and controlled integrations. Phase 5 remains out of scope.

[Screen captures](docs/phase4/README.md) · [Architecture, privacy and Phase 5 interfaces](docs/architecture4.md) · [Provider configuration](docs/providers4.md) · [Analytics](docs/analytics4.md) · [SDK, integrations and MCP](docs/ext4.md)

## Verification record

The starting checkout was 9191eda. No applicable AGENTS.md was found. The initial lab database had only core tables. The migration tests used a separate temporary database. The existing management instance was left running. Browser regressions use an isolated build with management and fixture ports remapped. They do not validate an installed customer deployment.

| Area | Outcome |
|---|---|
| Baseline | 16 backend tests, 17 frontend tests, production-mode contract and Phase 1–3 Chrome flows passed before integration. |
| Final automated suites | 26 backend tests passed, 17 frontend tests passed. TypeScript and Vite build succeeded. Starlette reports a TestClient HTTPX deprecation. The bundler reports dependency directive warnings. |
| Phase 1–3 regression | Production-mode import, scope rejection, project creation, lab, request utilities, socket, evidence, workflow, archive comparison, two assessments, triage and reload passed with Phase 4 wired in. |
| Local HTTPS | Chrome refused two untrusted lab certificates. Firefox used temporary loopback trust, verified TLS 1.3 and retrieved both homepages and JSON resources. These are origin logs. No independent HTTPS interception was verified. |
| Phase 4 Chrome | All 20 workspaces opened at 1500 × 1030 without a recorded page error or article overflow. Alt+A panel, knowledge upload and reindex, preview and cited answer, training, reviewer disposition, search, workflow, extension installation and execution, token issuance and revocation, report notes and reload passed. A later rerun exercised the final Phase 4 changes. |
| Assistant | Project isolation, scope filtering, injected HTTP body exclusion, untrusted document labeling, redaction examples, cloud denial, stale documents, ticket replay, invalid citations, size bounds and deletion passed. The tests exercise boundaries. They cannot establish universal prompt-injection resistance. |
| Providers | In-process mock HTTP contracts covered Ollama, llama.cpp, OpenAI, Anthropic, Gemini and compatible endpoints. No real model requests, credential validation or cloud spend. |
| Lifecycle | Alembic v10 → v6 → v10 passed, retained the project and passed the SQLite foreign key check. The downgrade destroys Phase 4 data. |
| Extensions and MCP | Invalid permissions, missing workflow approval, disabled grants, unauthorized tools, cross-project attempts, invalid identifiers and revoked sessions were rejected. Third-party Python execution is disabled. |

## Local measurements

Ten iterations in a new test-mode SQLite database using scripts/benchmark4.py. Medians are component measurements on this workstation. The test used a small synthetic document and scoped seeded records. The generation timer begins after context preparation.

| Operation | Median |
|---|---:|
| Lexical retrieval | 0.24 ms |
| Allowlisted project search | 13.64 ms |
| Built-in extension including scoped snapshot | 4.188 ms |
| First deterministic response chunk | 0.030 ms |
| Offline response generation | 1.555 ms |

Whole test process resident memory at completion was 98.5 MiB. No neural inference was performed. Neural time to first token, throughput and model memory remain unmeasured.

The analytics fixture had 60 training samples and 20 holdout samples with one deliberate latency outlier. Each method signaled that sample. Recorded evaluation durations were 38.3 ms for the robust baseline, 194.2 ms for Isolation Forest, 16.6 ms for Local Outlier Factor and 34.9 ms for DBSCAN. These are individual test measurements. They do not measure real-world accuracy. The browser workflow separately used 1,500 synthetic records with 1,125 training and 375 evaluation samples.

## Acceptance limits

- The default assistant is deterministic and evidence-based. Free-form generation requires a separately configured model. The optional local Sentence Transformers backend and live inference services were not installed or exercised. Model adapters receive text and stream progress. Copilot withholds model text until schema validation finishes. Model output can still be incorrect.
- Cloud prompts exclude original user prose, private documents, code, raw traffic, hosts and paths. Policy and manual approval are both required. Local redaction is best effort. Some knowledge sources, reviewer notes, dependency inventories and arbitrary project fields are intentionally absent from the assistant. No remote fallback or automatic training occurs.
- The retriever defaults to sparse lexical similarity. No FAISS service, curated advisory corpus, pgvector deployment or embedding-provider failover was verified. The document viewer uses a bounded version list. No whole-application virtualization certification was performed.
- Model versions preserve baselines, observations and metrics. Estimators are not deployed for continued prediction. Detection is sample-dependent. Search supports a bounded grammar. Remediation provides static guidance and limited framework examples with review before export. The side-by-side view does not perform general source analysis across all requested technologies.
- Workflow suggestions use keyword matching and a bounded six-step local sequence. There is no asynchronous branching workflow engine, independent cancellation of these short transforms or autonomous target interaction. The registry supports three built-in transforms. It has no third-party execution sandbox, online marketplace or automated updates.
- The MCP gateway offers nine read-only tools. No MCP mutations, approval-based write tools, full protocol certification or live development client tests. Developer integrations create local drafts. Repository imports, issue posting, remote webhooks, pull requests and file changes are absent.
- The eight report styles use deterministic record counts and editable reviewer notes. Reports cover scoped built-in findings with bounded history. They are unsigned drafts. Full report editing, generated business impact, PDF and DOCX remain open.
- The application still uses a single operator, local bearer authentication and unencrypted SQLite. No production multi-user authorization, live remote validation, generic proxy or deployment approval follows from these tests. See the [previous readiness audit](PRODUCTION_READINESS_REPORT.md).

## Reproduction

Install the updated requirements and frontend packages using the README. Chrome and the existing Playwright Firefox installation are needed for the complete local browser suite. Browser runs regenerate screenshots.

~~~powershell
.venv\Scripts\python -m pytest -qs backend
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.venv\Scripts\python scripts/browser_regression.py production check phase2 phase3 phase4 https
.venv\Scripts\python scripts/benchmark4.py
~~~
