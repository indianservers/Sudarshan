# Phase 2 workbench plan

Phase 1 baseline on Windows passed four pytest checks including a 0.718 s 100k record query, one Vitest formatting check and the Chrome workflow. The expected scope denial returned 403. No AGENTS.md was present. Existing gaps include browser proxy, certificate lifecycle, local-only fixture scope and compact SQLite models.

1. Reuse the project key, bearer authentication, loopback checks, rule evaluator, audit and Alembic connection. Add scoped records, jobs and results.
2. Route every active operation to a closed set of in-process fixtures or the local echo service. Never follow redirects or use imported origins. Bound concurrency and cancel abandoned jobs.
3. Extend the tab shell, Monaco and ECharts with 18 workspaces. Keep transformations, credentials and token analysis local.
4. Test migrations, scope changes, project separation, jobs and utilities. Re-run Phase 1 and exercise the new workflows in Chrome with a disposable database.

