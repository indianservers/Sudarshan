# Phase 6 scope and authorization

## What changed

Target Scope stores a start date, expiry, responsible contact and authorization reference with each rule in projects.config. Production project saves reject approved entries with missing expiry or blank contact or reference. Reversed dates return HTTP 422. UTC date boundaries are inclusive. Existing production approvals missing documentation fail closed when evaluated. Edit those entries in Target Scope. When there are several incomplete grants the form offers to mark the others Pending before saving. No approval is inferred from a hostname or from importing evidence.

The stored HTTP evidence predicate checks project archive status, scheme, hostname, port, path boundary, exclusions and current approval. It rejects malformed authorities, empty user information and invalid ports. The same check is used by intake and several consumers including assessment planning, assessment record processing, map filtering, search and extension summaries. The loopback lab independently matches its fixed origin, using the shared calendar check and segment boundaries. Schedule a grant with starts. Revoke access covered by another broader grant using an Excluded rule for the affected origin and path. A Pending rule alone does not override another approval.

## Verification and limits

Seven tests passed with python -m pytest -q backend/test_scope6.py backend/test_intake.py backend/test_backend.py. The tests use isolated local data. They exercise grant boundaries, missing approval metadata, malformed authorities, overlapping exclusions, lab scope and the production intake contract. Starlette emitted a TestClient dependency deprecation warning.

This is an operator attestation workflow. Reference and contact strings are not independently validated against an authorization authority. Expiry applies at evaluation time and does not purge historical data or revoke project read access. Legacy projects need reapproval before other edits can save. No remote connections were attempted. No IPv6 literal registration, per-category approvals, time-of-day windows, request budget enforcement or comprehensive worker revocation guarantee was added. The changes do not certify live traffic handling.
