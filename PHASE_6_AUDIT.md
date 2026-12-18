# Phase 6 engineering audit

Indian Servers Pvt. Ltd. · 18 December 2026 · Local engineering preview

**Commercial release blocked.** The tested workflow imports a reduced archive, evaluates stored observations, retains associated evidence, supports review and generates a report. It cannot establish that the original browser saw a genuine response. A production-mode test used constructed input in an isolated database. No owner staging address, access window or approved API path was provided. No external assessment, remote TLS connection or external WebSocket exchange was performed.

## Evidence index

- [All 105 screens and service inventory](docs/phase6_matrix.md) maps numeric routes, endpoints, Python services, data stores, environment requirements, test names and remaining gates. An executed suite establishes only the assertions exercised below.
- [Source marker inventory](docs/phase6_markers.md) lists file and line classifications. Regenerate in the Git checkout with python scripts/audit_phase6.py. The scan parses Python syntax and reads source, tests, configuration and documentation. Text search cannot establish absence of defects.
- [Authorization upgrade](docs/scope_phase6.md), [rule fixtures](docs/rule_coverage6.md) and [deterministic tool results](docs/tools_phase6.md) describe behavior changes, test boundaries and incompatibilities.

The baseline was commit 947a628. The checkout contains no tracked AGENTS.md or standalone Phase 1 or Phase 2 reports. Earlier evidence consists of README, docs/plan.md, docs/screens.md, PHASE_2_PLAN.md, FUNCTIONALITY_MATRIX.md, the Phase 3–5 reports, docs/architecture4.md and release and readiness documents. Review covered the route registry, frontend and backend modules, persisted records and migrations, local fixture servers, background services, provider and extension boundaries. The review was risk-based. No claim is made that every branch, UI control, migration path or platform was exercised.

## Changes and operator impact

| Area | Implementation and evidence | Remaining risk |
|---|---|---|
| Environment | Existing database mode binding is checked before migrations. Test now creates an ephemeral SQLite database unless SUD_DB is set. Pooled handles close before cleanup. Demo keeps its seeded project. Production starts empty. | A supplied test path persists. Shared browser storage and operator-managed exports require independent lifecycle review. |
| Approval | Approved production rules require a responsible contact, authorization reference and expiry. Inclusive UTC start/end dates, exclusions, host, scheme, port and path segment checks govern stored observations. Archived projects and incomplete approvals fail closed for evaluation. | Existing approvals may require editing. No central per-category policy, intraday window, shared remote request budget or remote worker enforcement. Previously stored history remains accessible to the authorized project operator. |
| Intake | HAR import can represent authorized remote origins and explicitly approved local development archives. Bundled fixture ports on localhost and 127.0.0.1 and reserved test and invalid suffixes remain blocked in production. Archive input limited to 100 entries and 64 KiB of reduced JSON per request. | Requires complete headers and operator attestation. Restricted path grammar, no IPv6 literals, raw bodies, authentication fields or query capture. No proof of origin. |
| History | Backend orders before pagination by time, latency, size or status. Imported metadata retains a bounded list of standardized header values and recognized HTTP version. The grid identifies imported, lab or unverified rows. Missing headers are labelled unavailable. | Existing archives cannot recover missing headers. Search is a substring scan. Project events invalidate cached queries rather than stream full packets. |
| Exports | Page CSV and JSON include time, method, status, duration, size, scheme, source and HTTP version. Free text, headers, bodies, host, paths and IDs are excluded. | Picked JSON is an analyst export with route identifiers. Review separately before sharing. It is not the sanitized page export. |
| Assessment | Archive checks reject missing, duplicate, obsolete and blank evidence. Generated records share assessment, transaction and rule references. Confirmation requires reviewer, reason, matching primary evidence, stored observation, matching outcome and current scope. Generic manual document writes cannot assert confirmation. | Existing legacy data is not rewritten. Reassessment can create a new fingerprint. Reviewers are self-identified in the operator workspace. Evidence can expire. Observations do not imply exploitability. |
| Background services | Scheduler and retention report state, last successful cycle, exception type and consecutive failures through ops5. Retention failures retry in 30 seconds. Scheduler checks every three seconds. UI displays these separately from worker registration. | Health is process-local. No independent watchdog, distributed execution, durable retry queue or automatic recovery of interrupted remote tasks. The supplied section 27 ended after the word Implement. |
| AI and extensions | Demo and test disable provider transport, provider discovery and model selection for inference. Production retains policy-gated providers. Offline rule answers are distinct. Extensions remain limited to built-ins and manifest review. | No real cloud or local inference was executed. Mock transport tests cover contracts only. Third-party code isolation and independent MCP interoperability remain open. |

## Network and release gates

The management server binds to 127.0.0.1:8765, with launcher authentication, origin/host checks and a project event channel. Protect the launcher token as an operator credential. The member service is a separate restricted interface. A controlled enterprise deployment was not tested.

There is no general intercepting proxy. Local HTTPS sites on 8878 and 8879 are controlled origins. The in-process lab and local WebSocket exercises are test resources. Intercept Review consumes stored records. No CA was installed, no browser trust configuration changed and no connection was held or forwarded. Do not configure a browser to use the management port as a proxy.

The HTTP client used for model providers is separate from assessment transport. Browser archives may describe remote websites, staging, internal services and APIs. Direct production HTTP replay, authenticated REST, GraphQL and SOAP exchanges, WebSocket exchange, connection pooling, remote cancellation and DNS or egress enforcement for such requests remain unimplemented or unverified. Request Studio and Astra exercises remain lab-only. Discovery works on stored resources. There is no remote crawler or active scanner. These capabilities cannot be advertised.

TLS Inspector compares browser and Python parsing of a supplied public leaf. It reports validity, subject, issuer, SANs and SHA-256. Negotiated protocol, chain trust and actual remote hostname validation require separate evidence. Dependency Intelligence uses supplied offline snapshots. General affected-range evaluation and verified live feed freshness are unavailable. No commercial certification or compliance conclusion follows from these screens.

## Executed verification

| Command or suite | Outcome | Boundary |
|---|---|---|
| python -m pytest backend -q --tb=short | 65 passed, one Starlette TestClient deprecation warning | Includes isolated production archive persistence and report digest after restart, ordering, direct confirmation denial, authorized confirmation, revocation, provider blocking and periodic task recovery. Three initial failures were fixed by moving the mode guard ahead of database access and disposing temporary SQLite handles. |
| npm.cmd --prefix frontend test | 45 passed across 16 files | Deterministic local tools and utilities. |
| npm.cmd --prefix frontend run build | Passed | TypeScript and Vite. |
| python scripts/browser_regression.py production history7 review8 workspace9 intercept10 verification6 | Passed in isolated Chrome | Constructed HAR through management API, selected header provenance, sanitized page JSON, assessment report, traffic review, workspace preferences, local HTTPS fixtures, certificate fingerprint agreement, worker service labels, recorded map and tool checks. |
| Passive check fixture matrix | 24 positive and 24 negative examples correctly classified, plus archive integrity checks | One positive and negative per built-in rule. No field accuracy estimate. Ambiguous and malformed archive results are separate from raw input coverage. |

## Required acceptance before release

1. Record an owner-approved staging inventory, named operators, dates, safe read-only paths, data handling policy and independent expected results. Arrange an isolated browser profile with synthetic accounts and no personal sessions.
2. Collect owner-provided server logs, certificate chain and browser network export for the approved transactions. Compare the authorized DNS result, browser origin, protocol, timestamps, method, response status, size and header availability against independent server evidence. Use a unique non-sensitive correlation path. Keep original evidence under owner control.
3. Import the reduced archive into an empty production workspace with explicit approvals. Verify rejected out-of-scope paths and expired approvals, persisted provenance after restart, reviewer attribution, report digest and retention. Reject unexplained mismatches and credential leakage.
4. Keep remote transport, live proxy, authenticated API and WebSocket acceptance separate from archive tests. Require independently observed end-to-end success, cancellation, timeout, rate and budget enforcement, revocation, denial of invalid certificates, and evidence of zero out-of-scope traffic. These checks are pending.
5. Require migration and recovery exercises, cross-platform installation, code signing, provider privacy review, multi-user isolation and independent security review before commercial release.
