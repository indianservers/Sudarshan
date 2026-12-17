# Intercept Review

Open Inspection → Intercept Review, or select Traffic History rows and choose Intercept Review. Use HTTP Inspector to import an authorized HAR if the project is empty. This is a post-capture workflow. It never pauses a connection, decrypts TLS, edits messages or sends requests to a target.

## Ten review features

1. Freeze the latest page of stored HTTP records. Refresh snapshot requests a new page and retains decisions for matching IDs. The difference count reflects unseen IDs on the current cached page.
2. Build a focused queue from selected history rows instead of the latest page.
3. Hide hosts and paths behind route numbers. Reveal only when needed. Query strings, fragments, notes and bodies are excluded from review snapshots. The parent workspace still loads normal project data.
4. Watch errors (400+), plain HTTP or latency above a configurable threshold.
5. Group repeated observations by scheme, host, method and query-free path. Click a selected group again to cycle through records.
6. Move through matching records with J and K or the navigation buttons. Times are UTC.
7. Compare status, duration, size and media type with the preceding matching observation in the snapshot. Different query values may share a route.
8. Mark reviewed, defer or reset each item. Decisions advance to pending work in the All view. Filter by state to follow progress.
9. Defer a filtered batch with confirmation. Undo up to 30 decisions including batches.
10. Export counts across the whole snapshot. No record IDs or route names are included.

Decisions are temporary and clear on navigation. Refresh clears undo history and drops records outside the new page. Use Review Organizer for longer-term tracking.

Run npm.cmd --prefix frontend test and npm.cmd --prefix frontend run build, then run python scripts/browser_regression.py intercept10 from the project virtual environment.
