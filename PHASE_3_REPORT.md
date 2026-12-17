# Phase 3 · Offline security intelligence

[Release decision and reproducible tests](PRODUCTION_READINESS_REPORT.md) · [20 browser captures](docs/phase3/README.md)

## Implemented workflow

Use demo or test mode for the walkthrough. Open Setup wizard, set up the local lab and approve its scope. Select Security Intelligence, New assessment and Synthetic lab fixtures. Preview the plan, review the endpoints and explicitly approve the run. No lab listener is required for this dataset. Use the monitor to pause, resume or cancel. Review observations in Vulnerability Center and compare a subsequent assessment. The alternative Stored HTTP traffic source uses only saved records. Production allows only that source.

The interface groups screens 32–51 into a dashboard, plans and profiles, discovery, relationship and coverage views, monitoring, standalone review tools, rules, triage, remediation, comparisons and history. The graph follows available HTML references without fetching pages. Imported metadata has no HTML body. Standalone API definition, JavaScript, PEM and dependency reviews run in the browser. They can contribute analyst evidence and do not automatically verify a remote service.

## Record and API boundaries

- Alembic v5 adds versioned settings, assessment plans, resource outcomes, events, finding fingerprints and history. The existing documents table holds findings and evidence. v6 binds derived policy observations to traffic with cascading deletion. Assessment snapshots survive traffic pruning.
- The authenticated API under /api/{project} handles POST observations, assess/preview and assess/start. Approval binds the plan, scope, rule snapshots and inputs to the project. The runner rechecks scope and source existence, limits each project to one run and allows four concurrent runs with a 120-second timeout. Restart cancels unfinished runs.
- The runner considers up to 1,000 recent traffic records and selects the latest eligible sample per origin, method and path up to the plan limit of 100. It does not infer coverage of other methods or body variants. Versioned custom header checks are confined to lab-enabled modes.
- Repeated observations retain evidence and increment occurrence counts. Reappearance after resolution requests retesting. Confirmation and severity changes require a reason. There is no automatic resolution or inferred CVSS score.
- A future Phase 4 consumer can read GET assess for the latest project view and GET reports/{run} for a finished run snapshot. Preserve rule versions, record provenance, check states and evidence identifiers. A partial or inapplicable check must stay separate from a pass. No Phase 4 service or external synchronization was verified.

## Validation limits

The fixed oracle evaluates 24 built-in rules across ten fictional records. All 20 labeled observations matched with no additional observations in that dataset. This cannot estimate real-world detection accuracy. Imported archives support only a subset of conditions. Header checks rely on the completeness of the operator-supplied record. The [functionality matrix](FUNCTIONALITY_MATRIX.md) lists omissions including live crawling, interception, target verification and remote transport.
