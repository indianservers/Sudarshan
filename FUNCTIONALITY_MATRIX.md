# SUDARSHANA functionality matrix

This is a source audit of the incoming implementation, before the mode and provenance corrections in this change. See [production readiness](PRODUCTION_READINESS_REPORT.md) for the resulting release state and test results. The screen numbers are zero-based indices in `frontend/src/core.ts`. Frontend filenames below are relative to `frontend/src`, Python files to `backend`. The audit distinguishes a functioning local operation from evidence that a remote integration works. No remote site was contacted for this audit.

## Network and control plane

| Component | Implementation inspected | Boundary and release impact |
|---|---|---|
| Management API and events | main.py protect, events, listener, core.ts api | Loopback HTTP 8765 and WebSocket notifications, launcher bearer token. One operator can reach all projects. This bind address is appropriate for local management. It says nothing about target connectivity. |
| Interception service | main.py, workbench.py, sites.py | No forwarding listener, browser proxy configuration service, CONNECT handling or traffic decryption pipeline. No generic HTTP, HTTPS or WSS interception. |
| Target transport | main.py allowed, observe and workbench.py execute | Explicit loopback check plus fixed lab paths, TestClient and HTTPX ASGITransport. Port 8877 represents an application in memory. No remote DNS, upstream TLS negotiation, redirected target validation or remote request rate control demonstrated. |
| TLS origins | sites.py | Two actual fixed HTTPS listeners on 8878 and 8879 with temporary certificates. The application itself serves the HTML and JSON and records successful GETs with a constant status and zero timing. The listener is the origin. No evidence of upstream interception or measured network latency. |
| Storage | db.py init, insert and migrations/versions | SQLite with Alembic, local project persistence. Seed data includes generated status codes and timings. Existing traffic schema has no original request body or full headers. A stored row alone cannot establish external provenance. |
| Execution controls | jobs.py, assessment.py | Queue controls, emergency stop, validation and resource limits apply to their own workers. These controls do not establish safe outbound execution. No remote transport exists to exercise cancellation in flight. |

## Phase 1

| Screen | Functionality and source | Gap found |
|---|---|---|
| 0 Overview | dashboard.tsx, main.py data aggregate project rows into series and totals | Demo records look like plausible monitoring data. Empty data and sample data must stay distinct. |
| 1 Projects, 11 Select project | manage.tsx, main.py projects, save, delete | Local CRUD and selection. Environment text is user metadata and cannot prove operating mode or authorization. |
| 2 Target Scope | manage.tsx, main.py Rule and allowed | Stored scope and expiry checks. A saved remote hostname does not make the lab transport a remote client. |
| 3 HTTP Inspector, 4 Traffic History | traffic.tsx and main.py data, action, observe | Filterable stored observations. Start and pause act on the lab. They do not arm a network proxy. |
| 5 Site Explorer | traffic.tsx | Builds a tree from observed hosts and paths. No independent inventory of unseen endpoints. |
| 6 Request Inspector | traffic.tsx Pane, db.py insert | Reconstructs header and message views from host, MIME, size and omission markers. JSON may be reformatted. These are summaries unsuitable for claims about exact wire bytes. |
| 7 WebSocket Inspector | main.py observe and traffic.tsx | Lab echo transcript and sample messages. No arbitrary remote frame stream. |
| 8 Activity Logs | manage.tsx, main.py and db.py | Recorded local actions and audit JSON export. No immutable external audit sink. |
| 9 Settings | manage.tsx, core.ts pref, main.py retention | Browser preferences and local retention. AI Assistant, Reports and Extensions listed as future features. |
| 10 Setup wizard | manage.tsx | Configures fixture scope only. No proof of control of an external target. |

## Phase 2 and subsequent local tools

| Screen | Functionality and source | Gap found |
|---|---|---|
| 12 Request Studio, 13 Collections, 14 Request History | requests.tsx, requestData.ts and workbench.py replay, documents, work | Editors, local persistence and actual fixture execution. Sending a request does not perform upstream HTTP communication. |
| 15 Astra Test Lab, 16 Results, 17 Analytics | jobs.tsx and jobs.py | Synthetic values, bounded fixture jobs and actual execution statistics. Results describe the lab only. |
| 18 Decoder Studio, 26 Security Toolbox | utilities.tsx, toolLogic.ts and regex.worker.ts | Local transformations and calculations. These operations legitimately run client-side. No external system validation. |
| 19 Diff Intelligence | utilities.tsx and toolLogic.ts | Local comparison of supplied inputs. Cannot reconstruct omitted headers or guarantee fidelity of a normalized response. |
| 20 Token Analyzer | utilities.tsx | Statistics over supplied samples or generated UUIDs. A small sample does not establish cryptographic security. |
| 21 Session Manager, 22 API Studio | requests.tsx and workbench.py execute | Synthetic sessions and fixture calls. No verified remote authentication, cookie jar or API exchange. |
| 23 WebSocket Studio | socket.tsx and workbench.py echo | Real local WebSocket connection to an application echo handler. No remote WS or WSS client. |
| 24 Evidence Studio, 25 Finding Details | evidence.tsx and workbench.py documents | Local document editing and index export. Analyst submissions are claims. They do not demonstrate an automated rule match. |
| 27 Workflow Designer, 28 Workflow Monitor | jobs.tsx and jobs.py | Job definitions and run controls use the same fixture executor. No external integration runner. |
| 29 Unified Logger | workbench.py log, event and work | Local module events, including client-reported actions. These records are insufficient to establish remote delivery. |
| 30 HTTPS Lab | sites.py and workbench.py sites | Local server lifecycle and certificate material. A successful visit tests fixture serving only. |
| 31 Traffic Analyzer | analyzer.tsx and har.ts | Can process actual user-provided HAR files in the tab, compare summaries and export JSON. Imported data is reduced and separate from the persistent assessment queue in the incoming build. Stored-traffic view uses a page of results. |

## Phase 3

| Screen | Functionality and source | Gap found |
|---|---|---|
| 32 Security Intelligence | insights.tsx, assessment.py index | Charts derived from assessment data. Fixture outcomes are only meaningful against their labeled inputs. |
| 33 New Assessment, 34 Profiles | assessment.tsx, assessment.py prepare, resources, start | Plan review, approval and persisted settings. Inputs are ten synthetic records or a bounded selection of stored rows. Stored lab traffic lacked independent provenance. |
| 35 Drishti Discovery, 36 Website Map, 37 Endpoint Coverage | chakra.py discover and insights.tsx | Parses supplied material and graphs known items. Graph samples up to 150 records. No live crawler or complete site coverage claim. |
| 38 Assessment Monitor, 50 History | assessment.tsx and assessment.py run, control, index | Worker progress, pause, resume, cancel and saved events. Recent run index limited to 50. No durable external scheduler. |
| 39 Passive Intelligence | chakra.py and assessment.py resources | Actual offline rules include header and cookie checks. Missing header capture prevents conclusive checks. Absence of telemetry cannot establish a missing security control. |
| 40 API Security | reviews.tsx and reviewLogic.ts | Local definition review and comparison to a page of observations. No live API operation or authorization verification. |
| 41 JavaScript Analyzer | reviews.tsx and reviewLogic.ts | Local source parsing and static indicators. No execution proof or browser runtime analysis. |
| 42 TLS Inspector | reviews.tsx and reviewLogic.ts | PEM metadata and issuer signature checks on supplied material. No upstream handshake, trusted chain construction or revocation proof. |
| 43 Dependency Intelligence | reviews.tsx and reviewLogic.ts | Local inventory and exact-version snapshot lookup. Example feed synthetic. No maintained automatic feed or full affected-range resolution. |
| 44 Rule Studio | assessment.tsx and assessment.py customize | Versioned declarative header checks, fixture preview and export. No general validation engine. |
| 45 Vulnerability Center, 46 Finding Workspace | triage.tsx, assessment.py record_finding, review, merge | Generated records linked to rule and evidence, assignment and review history. Manual confirmation is an analyst decision. A merge does not establish exploitability. |
| 47 Coverage Map | insights.tsx | Matrix of recorded checks. Advisory taxonomy only. Unknown and inapplicable checks cannot count as demonstrated compliance. |
| 48 Remediation Center | triage.tsx and assessment.py review | Persisted workflow decisions and retest requests. No deployment, external issue synchronization or automatic proof of remediation. |
| 49 Compare Assessments, 51 Summary | insights.tsx and assessment.py | Stored outcome comparison and filtered JSON summaries. Changes in scope and rules can change counts. This is not a signed assessment report. |

## Phases 4 and 5 at audit time

Phase 4 has since added screens 52–71. See the [Phase 4 report](PHASE_4_REPORT.md) for the current capabilities and limitations.

No distinct implementation, migration series, screen group or acceptance suite was identifiable for either phase beyond the above features. The available project tree contains phase 2 and 3 plans and the screen registry ends at 51. No complete specifications for phases 4 and 5 were present in the tree. Their acceptance status is **unverified**. Future-feature notices, local exports and individual utilities do not establish delivery of either phase.

## Interpretation

The incoming application has working local APIs. The principal misleading behavior is a real API returning fixture-derived data behind a control whose name can suggest remote operation. A successful HTTP response from the management API only proves that the local action ran. Source review covers the registered screens and shared execution paths. Browser regression covers selected workflows, without exhaustive click-by-click certification of every control or proof of external operation.
