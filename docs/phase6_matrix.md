# Phase 6 functionality inventory

Routes are numeric screen IDs in frontend/src/core.ts, dispatched by main.tsx and bench.tsx. Shared rows identify a common service or workflow. Service names refer to backend Python files. Relative endpoints use /api/{p}/. Browser means local processing with no dedicated Python engine. Main workspace bootstrap, project polling and optional event logging may still occur. SQLite table names indicate primary storage or inputs.

Network defaults to local management only. D uses controlled fixtures or offline exercises. Routes 23 and 30 use local listeners, 52 and 61–62 can involve configured providers and 69 supports a local MCP client. None demonstrates upstream interception or remote assessment.

P means partially implemented. U means implemented but unverified. D means demonstration only. C means requires external configuration. All rows remain blocked for commercial release pending the checks in the last column and integrated acceptance. The test column identifies related suites, including smoke coverage. Python names expand to backend/test_NAME.py, B to frontend/NAME.cjs and V to frontend/src/NAME.test.ts. See [executed verification](../PHASE_6_AUDIT.md) for run results. Where no specific check was reported, the individual workflow remains unverified.

| Route and feature | Service and endpoint | Data | Status | Related tests | Limits and release gate |
|---|---|---|---|---|---|
| 0 Overview | main data | traffic | U | backend B:check | Aggregates stored rows only. Check empty and large projects. |
| 1 Projects, 11 Select project | main /api/projects /api/{p} | projects | U | backend B:production | Local CRUD. Verify archive and restore across upgrades. |
| 2 Target Scope | main /api/projects + scope6 + assessment permitted | projects.config | P | scope6 intake B:production | Three scoped tests executed with intake. No budget or per-category grants. Validate revocation across workers. |
| 3 HTTP Inspector | main data action + intake observations | traffic observation_metadata | P | intake B:production | Import of sanitized evidence. No live proxy. Validate provenance and completeness. |
| 4 Traffic History | main data action /events/{p} | traffic observation_metadata | P | backend B:history7 | Project notifications refresh stored data. Validate filtering and redaction at scale. |
| 5 Site Explorer | main data | traffic | P | B:check | Observed routes only. Measure coverage against known inventory. |
| 6 Request Inspector | main data | traffic | P | B:check | Summary fields omit wire content. Check incomplete records. |
| 7 WebSocket Inspector | main data lab/{name} | traffic | D | backend V:frameReview B:review8 | Lab frames only. External socket capture unavailable. |
| 8 Activity Logs | main data | audit | P | backend B:check | Local export. Verify retention and audit integrity. |
| 9 Settings | main retention | retention and browser | U | backend B:check | Test expiry, retention rollback and browser isolation. |
| 10 Setup wizard | main /api/projects | projects | P | B:production | Setup guidance. No target ownership verification. |
| 12 Request Studio, 13 Request Collections, 14 Request History | workbench replay work documents | documents results | D | workbench V:requestData B:requestcheck | In-process fixture requests. No authorized remote transport. |
| 15 Astra Test Lab, 16 Astra Test Results, 17 Astra Test Analytics | jobs jobs jobs/{j}/{action} /api/emergency/stop | jobs results | D | jobs B:phase2 | Fixture execution only. Validate recovery and budget limits. |
| 18 Decoder Studio | browser toolLogic Decoder7 | browser | U | V:recipe8 V:byteLayers V:toolsPhase6 B:review8 | Check chain limits and malformed inputs. |
| 19 Diff Intelligence | browser utilities toolLogic | browser | P | V:toolLogic V:toolsPhase6 B:verification6 | Supplied input only. Check protocol-specific fidelity. |
| 20 Token Analyzer | browser utilities | browser | P | V:toolLogic B:utilcheck | Descriptive sample statistics. No security assurance. |
| 21 Session Manager, 22 API Studio | workbench replay documents | documents results | D | workbench B:requestcheck | Fixture sessions and API examples. External protocol acceptance pending. |
| 23 WebSocket Studio | workbench /studio/{p} | local connection | D | B:socketcheck | Loopback echo only. No upstream WS or WSS. |
| 24 Evidence Studio, 25 Finding Details | workbench documents work | documents | P | intake workbench B:evidencecheck | Analyst claims require provenance review. Check deletion integrity. |
| 26 Security Toolbox | browser utilities regex.worker | browser | U | V:toolLogic B:utilcheck | Check input limits and timeout behavior. |
| 27 Workflow Designer, 28 Workflow Monitor | jobs jobs jobs/{j}/{action} | jobs results | D | jobs B:phase2 | Fixture workflows. No external orchestration. |
| 29 Unified Logger | workbench work event/{name} | operations | P | workbench B:phase2 | Bounded event history. Validate audit completeness. |
| 30 HTTPS Lab | workbench sites sites/{mode} fixture-walk + sites | traffic | D | B:https | Local HTTPS origins only. No proxy. |
| 31 Traffic Analyzer | main data + browser har | traffic and tab | P | V:har B:analyzercheck | Limited stored page or supplied archive. Verify memory limits. |
| 32 Security Intelligence | assessment assess + lab6 lab6 | assessments documents | P | assessment lab6 B:verification6 | Stored assessment charts and local exercises. Verify mode labeling. |
| 33 New Assessment, 34 Assessment Profiles | assessment assess/preview assess/start assess/profiles | assessment_settings assessments | P | assessment intake B:phase3 | Offline plans. Test cancellation and scope changes. |
| 35 Drishti Discovery | map6 map6 map6/compare + assessment assess | traffic assessed_resources | P | map6 B:verification6 | Recorded links only. Verify normalization and exclusions. |
| 36 Website Map, 37 Endpoint Coverage | assessment assess + chakra discover | assessed_resources | P | assessment chakra B:phase3 | Known resources only. Graph samples limit completeness. |
| 38 Assessment Monitor, 50 Assessment History | assessment assess assess/{j}/{action} | assessments assessment_events | P | assessment B:phase3 | Local worker and bounded history. Check restart recovery. |
| 39 Passive Intelligence | assessment assess + chakra analyze | assessed_resources finding_keys | P | chakra rule_integrity6 | Offline checks. Require per-rule accuracy and evidence verification. |
| 40 API Security | main data + browser reviewLogic | traffic and tab | P | V:reviewLogic B:phase3 | Definition and observation comparison only. No live API verification. |
| 41 JavaScript Analyzer | browser reviewLogic | tab | P | V:reviewLogic B:phase3 | Local static indicators. Requires analyst review. |
| 42 TLS Inspector | browser reviewLogic + cert6 POST cert6 | tab | P | cert6 V:reviewLogic B:verification6 | Supplied PEM only. No upstream handshake validation. |
| 43 Dependency Intelligence | browser reviewLogic | tab | P | V:reviewLogic B:phase3 | Snapshot matching. Verify feed provenance, freshness and range coverage. |
| 44 Rule Studio | assessment assess/rules | assessment_settings | D | assessment B:phase3 | Lab declarative checks only. Validate applicability before use. |
| 45 Vulnerability Center, 46 Finding Workspace, 48 Remediation Center | assessment assess review/{i} merge/{i}/{into} | finding_keys finding_history | P | assessment V:issueLogic8 B:review8 | Manual triage and retest requests. Verify evidence continuity under merge. |
| 47 Coverage Map, 49 Compare Assessments, 51 Assessment Summary | assessment assess + intake reports/{run} | assessments assessed_resources | P | assessment intake B:phase3 | Scope and rule changes affect comparisons. No certification. |
| 52 Divya Astra AI Copilot | astra astra astra/preview astra/ask | astra_messages astra_threads astra_refs | P | astra B:phase4 | Offline and optional configured provider. Verify citations and data sharing. |
| 53 AI Traffic Intelligence, 54 Anomaly Intelligence, 55 Model Training and Evaluation | analytics4 analytics analytics/train analytics/models | anomaly_models anomaly_observations | P | analytics4 B:phase4 | Project-specific baselines. Validate drift and accuracy. |
| 56 AI Finding Analyst, 57 AI Remediation Engineer | analytics4 analytics analytics/review | analytics_reviews | P | analytics4 B:phase4 | Review suggestions. Require human validation. |
| 58 Natural Language Search | analytics4 analytics/search | traffic | P | analytics4 B:phase4 | Restricted search. Check scope exclusions. |
| 59 Security Knowledge Library, 60 Knowledge Document Viewer | astra astra/library astra/search astra/library/{i} | astra_documents astra_chunks astra_vectors | U | astra B:phase4 | Check deletion, isolation and indexing limits. |
| 61 Local Model Manager, 62 Cloud Provider Configuration | providers4 providers4/model providers4/test/{i} providers4/discover | da_provider da_model | C | providers4 B:phase4 | Real provider and credentials required. Mock contracts insufficient. |
| 63 AI Usage Dashboard, 64 AI Governance Center | providers4 providers4 providers4/policy providers4/global | da_usage da_policy da_config | P | providers4 B:phase4 | Check policy enforcement and reconcile usage against provider records. |
| 65 Intelligent Workflow Designer | ext4 ext | review_flows | P | ext4 B:phase4 | Review flows only. Verify approval lifecycle. |
| 66 Extension Marketplace, 67 Installed Extensions, 68 Extension Permission Inspector | ext4 ext | extension_grants extension_activity | P | ext4 B:phase4 | Built-in catalog and grants. Third-party Python execution disabled. |
| 69 MCP Gateway Management | ext4 ext /mcp/{p} | gateway_clients gateway_sessions gateway_permissions | P | ext4 B:phase4 | Local gateway. Test independent clients and revocation. |
| 70 Developer Integration Hub | ext4 ext | developer_drafts | P | ext4 B:phase4 | Draft integration artifacts only. Verify independent consumer. |
| 71 AI Report Generator | astra astra/draft astra/draft/{i} | astra_reports | P | astra B:phase4 | Drafts require human evidence review. |
| 72 Enterprise login | identity5 /api/v1/login /api/v1/logout /api/v1/me | members local_sessions | P | identity5 B:phase5 | Local accounts. Verify session lifecycle and enterprise identity requirements. |
| 73 Organization selector, 74 Enterprise Command Center, 75 Workspace management | identity5 /api/v1/admin /api/v1/spaces /api/v1/projects | organizations workspaces project_spaces | P | identity5 B:phase5 | Organization filters do not prove tenant isolation. Check project linkage. |
| 76 Team management, 77 Role and permission management | identity5 /api/v1/members /api/v1/access | members local_sessions | P | identity5 B:phase5 | Preset roles. Validate least privilege across all APIs. |
| 78 Finding collaboration workspace, 79 Remediation task board | identity5 /api/v1/projects/{p}/cases | case_tasks case_events | P | identity5 B:phase5 | Local collaboration. Verify concurrent updates and cross-team access. |
| 80 Professional Report Designer, 81 Report preview | reports5 reports5/report reports5/preview reports5/export/{fmt} | reports5 | P | reports5 B:phase5 | Check fonts, evidence references and approval integrity. |
| 82 Assessment calendar, 83 Schedule configuration | ops5 ops5 ops5/schedule | ops_schedule | P | ops5 B:phase5 | One-time local schedules. Validate clock changes and restart. |
| 84 Distributed worker dashboard, 85 Worker details | ops5 ops5 + health6 | ops_workers and process memory | P | ops5 B:phase5 | Single-process workers. Distributed execution unavailable. |
| 86 CI/CD Integration Hub | reports5 reports5/gate | gates5 | P | reports5 B:phase5 | Policy gate only. Validate actual CI consumption. |
| 87 Developer API portal | identity5 /api/v1/openapi.json /api/v1/keys | service_keys | P | identity5 sdk5 B:phase5 | Local keys and SDKs. Check revocation and real consumer compatibility. |
| 88 Compliance Center, 89 Control details | reports5 reports5/control | controls5 | P | reports5 B:phase5 | Manual controls. Validate evidence links independently. |
| 90 Notification Center | ops5 ops5 | audit ops_read | U | ops5 B:phase5 | Local inbox. Verify per-user read isolation. |
| 91 License Manager | release5 /api/release5/verify | supplied file | C | release5 B:phase5 | Issuer key required. Signature checks alone do not enforce licensing. |
| 92 Backup and Restore | release5 /api/release5/backup /api/release5/verify | SQLite archive | P | release5 B:phase5 | Operator-managed keys. Require restore drill. |
| 93 System diagnostics, 94 Application updates | release5 /api/release5 /api/release5/verify | runtime and file | P | release5 B:phase5 | Local diagnostics and verification. No update deployment. |
| 95 Training Academy, 96 Instructor dashboard | ops5 ops5/academy ops5/quiz | ops_lessons | P | ops5 B:phase5 | Local lessons. Verify instructor access boundaries. |
| 97 Enterprise settings, 98 About Sudarshana, 99 Installation and first-run wizard | browser Enterprise5 + main /api/bootstrap | browser settings | P | B:phase5 | Preferences, version and guided steps. Check fresh installs. |
| 100 Review Organizer | main data + browser Organizer9 | traffic and localStorage | P | V:Organizer9 B:organizer9 | Independent browser snapshots. Require retention review. |
| 101 Message Inspector | browser Inspector9 httpInspect9 | tab | U | V:httpInspect9 B:workspace9 | Pasted text. Check malformed and normalized content. |
| 102 Sequence Lab | browser Sequence9 sequenceStats | tab | D | V:sequenceStats B:workspace9 | Synthetic rows only. No live token collection. |
| 103 Workspace preferences | browser Preferences9 prefs9 | localStorage | U | V:prefs9 B:workspace9 | Project preferences. Verify upgrades and production route restrictions. |
| 104 Intercept Review | main data action + browser Intercept10 | traffic and tab | P | V:review10 B:intercept10 | Frozen post-capture queue. No live interception. Decisions clear on exit. |
