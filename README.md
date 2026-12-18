# SUDARSHANA
**Precision. Intelligence. Protection.**  
Indian Servers Pvt. Ltd. · Phase 6 · Engineering preview

[Production audit](PHASE_6_AUDIT.md) · [105-screen inventory](docs/phase6_matrix.md) · [Scope upgrade](docs/scope_phase6.md)

[Phase 5 results](PHASE_5_REPORT.md) · [User guide](docs/user5.md) · [Administration](docs/admin5.md) · [Developer guide](docs/developer5.md) · [Release gates](RELEASE_READINESS.md)

**Production release blocked.** See [readiness and staging procedure](PRODUCTION_READINESS_REPORT.md), [52-screen audit](FUNCTIONALITY_MATRIX.md) and [Phase 3 report](PHASE_3_REPORT.md).

[See 12 screens](docs/screens.md) · [Development checklist](docs/plan.md)

[HTTPS evidence, offline link traversal and local configuration checks](docs/verification6.md)

[Ten workbench improvements and comparison notes](docs/workbench7.md)

[Second workbench comparison and ten additional workflows](docs/workbench8.md)

## Divya Astra

[Phase 4 results and limitations](PHASE_4_REPORT.md) · [20 new screens](docs/phase4/README.md) · [Architecture](docs/architecture4.md) · [Optional model setup](docs/providers4.md)

Back up the database before upgrading. Install the updated Python dependencies and rebuild the frontend. Restart the management process to load the routes and migrate the selected database. The local preview retains the Phase 3 production restrictions.

Open **AI Copilot** or press **Alt+A**. Select approved sources, preview the exact evidence and send the question. The default engine summarizes evidence locally using deterministic rules. No cloud credentials or model downloads are required. To try the full workflow, complete a Phase 3 lab assessment in demo mode first. Training is optional and requires explicit approval and at least 40 scoped records.

Use **Knowledge library** to import reviewed text, **Models & governance** to manage permissions, and **AI reports** to prepare a draft. Untrusted plugins are disabled. See [analytics](docs/analytics4.md) and the [extension and MCP guide](docs/ext4.md).

## Start
On the prepared Windows workstation double-click **Start SUDARSHANA.cmd**. Keep the terminal open. A new authenticated tab opens on 127.0.0.1 port 8765. Stop with Ctrl+C. Use the new tab after restarting.

For a clean checkout use Python 3.13 and Node 24 from this directory.

~~~powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.venv\Scripts\python -m backend.main
~~~

On Linux use python3, .venv/bin/python and npm. On headless Linux set SUD_KEY to a private URL-safe random token of at least 32 bytes and open http://127.0.0.1:8765/#YOUR_TOKEN locally. Linux Docker Compose uses host networking to preserve loopback binding. Export SUD_KEY before running `docker compose up --build`. Linux and Docker remain untested.

## Choose a workspace

The source command defaults to demo. The installed launcher and container default to production. Set SUDARSHANA_MODE before launch to select demo, test or production. Stop your existing instance before starting another on the same management port. Use a fresh browser profile when changing between lab and sensitive workflows.

~~~powershell
$env:SUDARSHANA_MODE = "production"
.venv\Scripts\python -m backend.main
~~~

Production starts empty and supports offline records only. Create a project, approve the exact target scope, then use HTTP Inspector → Import HAR metadata. In Security Intelligence select New assessment → Stored HTTP traffic, preview and approve. Export the latest completed assessment from HTTP Inspector. Treat all exports as private. Each mode has a separate database. An existing unmarked database is accepted only as demo.

## Explore demo mode
1. Atlas Commerce contains fictional records. Select Projects → New project for an empty workspace. Synthetic data ages out of the dashboard window. History defaults to ten years.
2. Choose Setup wizard → Set up local lab → Approve lab scope. Start lab and run products. Open HTTP Inspector. Run echo for a WebSocket exchange. The lab uses in-process ASGI requests. 127.0.0.1:8877 is its scope label. Run an independent copy with `python -m uvicorn lab:app --app-dir test-lab --host 127.0.0.1 --port 8877`. The independent copy does not feed this workspace.
3. Select a row for details or right-click to expand. Ctrl+F searches the focused editor. Ctrl+K searches screens or traffic. Right-click a tab’s close icon to pin.
4. Stop lab disables fixtures. Project edits also stop observation. Settings controls retention. Project import sets rules to pending and excludes traffic. Exports can contain user notes. Keep secrets out of all free-text fields.

## Architecture
~~~mermaid
flowchart LR
 UI[React workspace] -->|Bearer HTTP| API[FastAPI on loopback]
 API --> Scope[Project and scope checks]
 Scope --> Lab[Demo and test fixtures]
 Scope --> Import[Offline HAR metadata]
 Import --> Store
 Store --> Review[Assessment and evidence]
 Review --> Report[JSON snapshot]
 Lab --> Store[SQLite via SQLAlchemy]
 API --> Store
 Store --> Query[Aggregates and pages]
 Query --> UI
 API -->|Project WebSocket refresh| UI
~~~

Single local operator. The startup token grants access to all projects. It is removed from the URL and stored in session storage. Protect the workstation and database. Alembic upgrades run at startup. SUD_DB overrides the mode-specific database path. Stop the app before copying the database for backup.

## API
Use the loopback host and same origin with Authorization Bearer and the launch token. Send JSON for writes.

| Route | Purpose |
| --- | --- |
| GET /api/projects | List configurations |
| POST /api/projects | Create with name and optional rules. Supply p query parameter for updates |
| DELETE /api/{p} | Delete project and traffic except last project |
| GET /api/{p}/data | Records, aggregates and latest 500 audit events. Filters include q, hours, host, path, method, status prefix, star, ws, minimum latency, mime, page and limit |
| POST /api/{p}/action | action is Start, Stop, Note, Bookmark, Delete, Settings or Export. Record actions require id |
| POST /api/{p}/lab/{name} | Run approved fixture without following redirects |
| POST /api/{p}/retention?days=30 | Apply now and hourly. Zero disables expiry |
| WS /events/{p} | Send launch token in first frame. Project version and refresh or heartbeat once per second |

The project read API and refresh event are provisional integration points for future modules.

## Verification

See [production readiness](PRODUCTION_READINESS_REPORT.md) for the current build, unit tests, isolated browser workflows, tested environments and known limitations. Keep the management interface on loopback. Do not store credentials or sensitive customer data in this preview.

## Review and workspace tools

See the [30 additions and verification guide](docs/workbench9.md) for Review Organizer, Message Inspector, Sequence Lab and Workspace preferences.

## Local application QA

From frontend with Node 22+, Chrome and npm dependencies installed, run
`node qa-demo.cjs` for a temporary local fixture. Three intentional failures
are followed by two clean runs. Open test-results/local-qa/local-demo/index.html.

Copy qa.example.json to my-app.json. Give each app a unique name and each
scenario a unique name. Set origin to the exact loopback origin without a
trailing slash. Replace paths and selectors with your own test data. Use
disposable data because clicks can submit forms. Each page starts signed out
in a fresh browser context. Third-party requests and WebSockets are blocked.
Use fill, click, visible and text steps. Add viewport with width and height
for mobile layouts. Automated WCAG checks cover the final page state only.
Contracts use independent GET requests and JSON Schema draft 7.

Run `npm run qa -- my-app.json --record` to save a passing load baseline
in .qa-baselines and `npm run qa -- my-app.json` for subsequent runs.
The tighter of maxLoadMs (default 3000) and baseline times 1.25 plus 100 ms
applies. A single navigation is a smoke check. Repeat noisy measurements.
Failures exit nonzero. HTML and JSON under test-results/local-qa/<name>
are replaced each run. Keep reports private as selectors can contain app data.
