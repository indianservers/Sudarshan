# SUDARSHANA production readiness

See the [Phase 6 audit](PHASE_6_AUDIT.md) for current scope requirements, data retention and verification. Earlier results below are historical.

**Release decision — blocked.** The verified deliverable is a local, single-operator workspace for offline review. The production setting isolates data and disables laboratory functions. It does not enable remote transport. No staging hostname or authorized read-only API route was supplied. No external sites were used.

[Source audit of all 52 screens and five phases](FUNCTIONALITY_MATRIX.md) · [Phase 3 implementation](PHASE_3_REPORT.md) · [Test screenshots](docs/phase3/README.md)

## Changes and operating boundaries

Select the mode before starting the process. The application authenticates its bootstrap request and shows the returned mode. Invalid modes fail startup. SQLite files have a mode binding checked before migration. A database with existing tables and no binding is accepted only as demo. Back up existing data before upgrading. Do not manually change the binding.

| SUDARSHANA_MODE | Default database | Behavior |
|---|---|---|
| demo (default) | sudarshana.db | Fictional Atlas project and generated records on first use. Synthetic lab and sample tools available. |
| test | Temporary database by default | Separate seeded workspace and controlled fixtures. Regression runner uses temporary files. Timings and IDs vary. |
| production | sudarshana.production.db | Empty first start. Explicit project creation and approved scope. Limited offline imports, stored analytics, local file reviews, evidence, triage and exports. |

SUD_DB can select a different file, subject to the same binding. Demo and test share lab code. A badge identifies the active mode. In production the backend rejects fixture generation, synthetic plans, lab-only rule previews, replay, echo, lab listeners and workflow/test dispatch. The UI removes the corresponding destinations. Production projects can use remote hostnames and explicit ports for offline records. A rule grants no independent proof of ownership.

## Network architecture

| Plane | Actual implementation |
|---|---|
| Management | The React workspace contacts FastAPI on 127.0.0.1 port 8765. An authenticated WebSocket sends refresh notifications. Local HTTP, bearer token and origin checks. No remote management deployment verified. |
| Lab | In-process ASGI requests use the logical port 8877. Two optional loopback HTTPS origins serve their own fixtures on 8878 and 8879. Their server-side logs are origin observations. No browser certificate authority was installed in this audit. |
| Interception | No independent forwarding proxy or upstream TLS session. External HTTP, HTTPS and WebSocket capture, API calls and remote request replay remain unavailable. |
| Authorized records | An operator imports metadata from a browser archive. Approved project origins can represent staging, private networks and public hosts. Import never resolves or fetches a recorded URL. No remote rate, redirect, DNS, certificate-validation or in-flight cancellation guarantees have been verified. |

## Offline review procedure

1. Start in production mode using the [README](README.md). Create a project. In Target Scope enter the exact host, scheme, port and path, record the authorization and expiry and set Approved. Prefer narrow paths. Exclusions take priority.
2. Prepare a small authorized HAR with complete response headers and no secrets in paths or filenames. In HTTP Inspector select **Import HAR metadata**. Confirm the listed hosts and authorization. Cancel if the archive contains unrelated entries. The entire batch fails on a rejected record.
3. Browser limits are 10 MB input, 100 records and 64 KiB reduced JSON. Each record needs a valid timestamp with timezone, HTTP method, MIME, size, elapsed time and supported response headers. Encoded paths, ambiguous traversal, unsupported formats and certain repeated headers are rejected. No IPv6 support. The importer drops query strings, request headers, bodies and cookie values. Selected response header values cross the local management boundary transiently. Paths, timings, sizes and derived condition results persist. Review sensitive paths before import.
4. Open Security Intelligence, choose New assessment and Stored HTTP traffic. Preview, approve and start. Results use the saved policy outcomes with matching rule versions. Missing body data limits coverage. Results may be Partial or N/A. A rule that passed on a single sample cannot establish a website-wide guarantee.
5. Use Vulnerability Center to inspect evidence, reviewer decisions and history. Imported evidence is operator supplied. Its origin cannot be authenticated from a HAR. Imported records carry explicit provenance and unknown synthetic status. Lab records carry a synthetic flag. The system cannot detect a forged archive. Generated evidence is protected from generic edits. Production manual findings require a rule and project-local evidence. Analysts remain responsible for the accuracy of manual assertions.
6. In HTTP Inspector download **Latest assessment report**. The JSON includes mode, project, run, scope digest, rule versions, evaluated records, source, evidence, finding references and counts. The checksum is SHA-256 of Python JSON with sorted keys, default ASCII escaping and compact separators. It detects changes only against a trusted copy. It is unsigned. Reports are snapshots of assessment checks, excluding later manual decisions. Separate local Traffic Analyzer file comparisons do not persist as assessment inputs.

## Verification performed

Windows workstation with Python 3.13, SQLite, Node, Vite and Chrome. Linux, Docker, other browsers and multi-user deployments remain unverified.

| Check | Observed result |
|---|---|
| Backend pytest | 16 passed. Includes startup mode mismatch and unmarked database rejection, production route denials, scope, mixed-batch rollback, evidence protection, assessment controls and report recovery after process restart. Starlette emitted a TestClient dependency deprecation warning. |
| Frontend Vitest and build | 17 tests passed across five files. TypeScript and Vite build succeeded with bundler warnings. |
| Chrome production-mode contract | Disposable database, fabricated archive and no network target. Created first project, approved scope, imported one record, checked omitted secrets, confirmed lab source unavailable, ran offline review and downloaded JSON. Passed. This test cannot validate external authenticity. |
| Chrome Phase 1 | Dashboard layout and navigation, lab, project and denial checks passed. The deliberate denial returned HTTP 403. Updated the assertion for the new mode-aware denial message. |
| Chrome Phase 2 | Local request, utility, socket, evidence, test lab, workflow, TLS controls, archive comparison and grid transfer checks passed. |
| Chrome Phase 3 | Two fixture assessments, pause and resume, review workflow, all 20 screens, lab certificate signature and reload passed. |
| Remote staging | **Not executed.** No DNS, HTTPS, API, external certificate, capture or network-control acceptance result. |

Reproduce from the repository root after installation. The browser runner copies code and built assets into a temporary directory and remaps loopback ports to 18765, 18878 and 18879 to leave the existing demo alone. It copies Phase 3 screenshots back. This validates a port-adjusted build. Browser coverage is workflow-based and does not certify every button.

~~~powershell
.venv\Scripts\python -m pytest -qs backend
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.venv\Scripts\python scripts/browser_regression.py production check phase2 phase3
~~~

## Owner-controlled staging acceptance

Use a separately hosted staging environment only after the owner supplies written authorization, exact approved origin, read-only page and API paths, testing window, rate limit and stop contact. Use a dedicated profile without production credentials. Preserve normal certificate trust. Stop at an unexpected host, certificate warning or redirect outside scope. Never substitute a third-party site.

| Acceptance check | Evidence required | Current status |
|---|---|---|
| Connectivity and DNS | Owner confirms expected address and service logs. Record time and resolver outcome from the test workstation. | Pending authorization |
| HTTPS and API | Visit the agreed page and read-only endpoint once each in a normal browser. Correlate status, timestamps and non-secret request IDs with staging logs. | Pending authorization |
| Browser and application capture | Compare a redacted browser archive with staging logs. Import the allowed subset. Verify scheme, path, method, timing and policy outcomes. A direct live capture would require its own matching record. | Archive workflow tested locally only. Live capture blocked |
| TLS | Compare the approved host and validity with the browser certificate viewer and uploaded PEM. Independently verify trust, negotiated protocol and rejection of invalid certificates before accepting any application transport. | PEM review local only. Handshake validation blocked |
| Scope | Use offline copies with an excluded path and expired authorization. Require rejection and no persisted batch. Check server logs for zero unintended requests. | Local rejection tested |
| Persistence and reporting | Restart on the same database. Match recorded IDs, rule versions, evidence, count totals and report digest to the saved snapshot. | Local restart tested |
| Rate and cancellation | Require owner-side logs demonstrating compliance and prompt cessation on cancel for every future outbound integration. | No remote worker to validate |

## Remaining release blockers

- No live target connection or interception engine, remote WebSocket observation, remote replay or independent API transport. The lab cannot substitute for staging validation.
- Imported facts are limited to supplied records. No full response bodies or raw wire evidence. The importer precomputes built-in header and cookie conditions, so changes in rules may require reimport. Browser exports can omit headers and cookies. Analyst attestation cannot correct missing source data.
- TLS review is limited to certificate files and local checks. No complete chain, revocation or negotiated-protocol verification. Dependency review requires a supplied snapshot and is limited to exact versions. No automatic advisory updates or full affected-range resolution.
- Single bearer token grants workspace-wide access. SQLite and exports lack application-level encryption, tenant separation and tamper-resistant audit storage. Retention of traffic does not remove derived records or downloaded reports. Review retention and deletion procedures separately.
- The visible assessment history is bounded. The latest-report button searches the newest 50 runs. A prior completed run outside that window needs its ID. High-volume, accessibility, interruption, cross-platform and exhaustive control testing are incomplete.
- This audit predates the [Phase 4 implementation and tests](PHASE_4_REPORT.md). Phase 5 remains unimplemented. The production release remains blocked.
