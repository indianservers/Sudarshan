# Development and verification

Follow [source setup](../README.md). Use Python 3.13 and Node 24. The React shell, common controls, theme and navigation live under frontend/src. Enterprise5 loads Reports5, Ops5 and Release5 on demand. The member entry point avoids legacy operator queries. Keep the two paths distinct. Test both with temporary databases.

FastAPI installs the new modules from backend/main.py. The identity middleware restricts non-operator tokens to an explicit set of methods and routes. Project handlers scope queries again. New member operations need both checks, conflict tests and cross-organization rejection tests. Migrations v11 through v13 add local identity and collaboration, report records and worker state. Use a backup before migration. Downgrades discard module data.

Download the authenticated OpenAPI document in Developer API portal. The schema describes management and member routes too. [Python and TypeScript clients](sdk5.md) implement scoped reads. Requests use JSON, the local Host and a Bearer token. Expect 401 for invalid credentials, 403 for forbidden access, 409 for conflicts, 422 for invalid fields and 429 on throttling. Correlate normal responses with X-Request-ID. [Extension and MCP architecture](architecture4.md) describes the earlier modules.

Run from a Python environment with the pinned requirements and frontend dependencies installed. Browser checks require local browsers and their Playwright support. They replace ports only inside disposable copies.

    python -m pytest -q backend
    npm --prefix frontend test
    npm --prefix frontend run build
    python scripts/browser_regression.py production check phase2 phase3 phase4 https
    python scripts/browser_regression.py phase5
    python -m scripts.benchmark5
    python scripts/package5.py
    python scripts/verify5.py releases/Sudarshana-1.0.0-preview.zip

Only run verify5 on locally built, trusted input. The smoke step executes the packaged installer. Validate provenance independently for any externally supplied software. Package generation uses a source allowlist and fixed ZIP timestamps. Cross-platform reproducibility has not been established.
