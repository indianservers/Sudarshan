# Release decision — HOLD

Internal evaluation on an isolated Windows workstation is the only tested deployment. The package is unsigned. Do not publish it as a verified production release.

| Acceptance area | Evidence | Gate |
| --- | --- | --- |
| Inspection, manual tools, assessment | Production import, controlled workbench, two local HTTPS fixtures and stored-data regression suites | Partial. Require independent authorized staging evidence for any live-network claims. |
| AI | Phase 4 local Chrome regression | Partial. Verify each supported model/provider separately. |
| Identity and access | Cross-organization denials, role checks, archived workspace and revoked credential tests | Partial. Require independent authorization review and enterprise identity support before hosting. |
| Reports and team workflows | Seven formats exercised in backend tests, PDF download and member note visibility in Chrome | Local pass. Validate multilingual layout and approval requirements before customer use. |
| Workers | Local registration, changed approval rejection, completion, cancellation and revocation | Local pass. Fleet authentication, isolation and failover unimplemented. |
| Recovery | Encrypted snapshot, tamper rejection, separate restored database and credential invalidation | Local pass. Rehearse customer-sized recovery and record recovery objectives. |
| Deployment | Windows Python 3.13 source install and smoke test | Partial. Linux, Docker, native installer, signing, upgrade and uninstall require verification. |
| Security and licensing | Engineering review, pinned inventory and partial notice collection | Blocked. Require advisory scan, independent review, no unresolved verified critical/high issues, notice clearance and signed artifacts. |
| Scale | [Local measurements](PERFORMANCE_REPORT.md) | Partial. Repeat under sustained concurrent application load with agreed thresholds. |

Rebuild and rerun [the verification workflow](docs/developer5.md) after each correction. Preserve logs, artifact digests and rollback evidence with release approval. No external deployment was performed.
