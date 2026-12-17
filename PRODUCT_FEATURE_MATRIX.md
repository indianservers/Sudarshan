# Product feature matrix

See [screens 0–51](FUNCTIONALITY_MATRIX.md) and the [Phase 4 audit](PHASE_4_REPORT.md) for module details. The [Phase 5 gallery](docs/phase5/README.md) shows the local test environment. Screen numbers are zero-based.

| Screens | Verified scope | Limits |
| --- | --- | --- |
| 0–11 | Desktop shell, projects, scope, history and local fixtures. Production HAR metadata import. | No general HTTPS proxy or remote observation. |
| 12–31 | Local request tools, comparison, workbench, training and evidence workflows | Active exercises restricted to controlled fixtures. |
| 32–51 | Stored-traffic and lab reviews, findings, evidence and coverage | No remote discovery or active validation. |
| 52–71 | Local assistant workflows, governance, extension inspection and MCP management | Live provider and external integration coverage limited. |
| 72–75 | Local sign-in, directory, organization filter, aggregate activity and project linking | Permanent link. Organization filter affects summaries only. No tenant hosting. |
| 76–77 | Member provisioning, team labels, ten role presets, disabling and session revocation | No delegated administration, custom roles, enterprise SSO or MFA. |
| 78–79 | Scoped finding search, assignments, notes, optimistic concurrency, task review and expiry | No attachment uploads, automatic retests or external ticket synchronization. |
| 80–81 | Report editor, preview and seven export formats | No immutable approvals. PDF fonts have limited character coverage. |
| 82–85 | One-time scheduled stored-record reviews, approval, local worker lifecycle, cancellation | Single process. No distributed queue or recurring calendar. |
| 86–87 | Advisory policy, versioned API, read keys, OpenAPI and two SDKs | No hosted CI or external delivery. |
| 88–89 | Manual control tracking and evidence references | No automated compliance certification. |
| 90 | Local project audit inbox and read markers | No external messaging. |
| 91 | Offline license signature verification | No enforcement, activation or issuer service. |
| 92 | Authenticated backups, verification, restore to another file | Operator-managed keys, manual scheduling, 256 MiB limit. |
| 93–94 | Local diagnostics, signed metadata and package hash verification | No update installation or remote observability. |
| 95–96 | Lessons, quizzes, local exercise and instructor progress | No hosted classrooms, certificates or LMS integration. |
| 97–99 | Contrast setting, governance links, version and first-run checklist | Guided navigation, no native setup wizard. |
