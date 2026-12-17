# SUDARSHANA
**Precision. Intelligence. Protection.**  
Indian Servers Pvt. Ltd. · Phase 1 local development build

[See 12 screens](docs/screens.md) · [Development checklist](docs/plan.md)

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

## Explore
1. Atlas Commerce contains fictional records. Select Projects → New project for an empty workspace. Synthetic data ages out of the dashboard window. History defaults to ten years.
2. Choose Setup wizard → Set up local lab → Approve lab scope. Start lab and run products. Open HTTP Inspector. Run echo for a WebSocket exchange. The lab uses in-process ASGI requests. 127.0.0.1:8877 is its scope label. Run an independent copy with `python -m uvicorn lab:app --app-dir test-lab --host 127.0.0.1 --port 8877`. The dashboard observes only the in-process fixtures.
3. Select a row for details or right-click to expand. Ctrl+F searches the focused editor. Ctrl+K searches screens or traffic. Right-click a tab’s close icon to pin.
4. Stop lab disables fixtures. Project edits also stop observation. Settings controls retention. Project import sets rules to pending and excludes traffic. Exports can contain user notes. Keep secrets out of all free-text fields.

## Architecture
~~~mermaid
flowchart LR
 UI[React workspace] -->|Bearer HTTP| API[FastAPI on loopback]
 API --> Scope[Project and scope checks]
 Scope --> Lab[Fixed ASGI lab]
 Lab --> Store[SQLite via SQLAlchemy]
 API --> Store
 Store --> Query[Aggregates and pages]
 Query --> UI
 API -->|Project WebSocket refresh| UI
~~~

Single local operator. The startup token grants access to all projects. It is removed from the URL and stored in session storage. Protect the workstation and database. Alembic upgrades run at startup. SUD_DB overrides sudarshana.db. Stop the app before copying the database for backup.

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
Run with port 8765 free and Google Chrome installed.

~~~powershell
.venv\Scripts\python -m pytest -qs backend
npm.cmd --prefix frontend test
.venv\Scripts\python scripts/check.py
~~~

Windows checks passed for TypeScript and Vite, four pytest tests, one Vitest formatting test and a Playwright Chrome workflow across all screens. Checks include overview overflow at four widths, lab setup, reload, project creation and missing authorization. The expected denied request returns 403. A 100,000-row test with 1,000 paths returned page 1,000 and aggregates in about 0.68 seconds. This is one local measurement. Starlette warns about its HTTPX test client dependency.

## Open Phase 1 items
- Browser proxy, certificate lifecycle, independent inspection listener and external WebSocket observation are absent. No changes to system settings. Only fixed lab fixtures create new traffic. Message views reconstruct stored metadata and bodies, so they cannot reproduce exact wire transcripts.
- Project configuration uses JSON alongside a compact traffic table. Full normalization, PostgreSQL, encryption at rest, multi-user access controls, complete auditing, security review and sustained load testing remain open.
- Some advanced filters, grid column controls, traffic import, project form autosave, endpoint bookmarks, binary frames, decoding tools, accessibility checks and full end-to-end coverage remain open. Sorting applies to a page. Endpoint lists are returned together.
- This build is for local development with fictional data. Do not expose it to the network or enter customer secrets.
