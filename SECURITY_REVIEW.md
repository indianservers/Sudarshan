# Phase 5 engineering review

The trust boundary is one operator-controlled workstation. An operating-system user with file access can read or modify SQLite and replace application code. A launcher credential has access across all organizations. Do not host unrelated tenants on this service.

| Boundary | Implemented and checked | Remaining risk |
| --- | --- | --- |
| Identity | Salted scrypt passwords, 12-character minimum, opaque session digests, eight-hour expiry, session revocation and default-deny route checks | No MFA, federation, password reset or distributed throttling. Login limit is shared by all local users. |
| Projects | Organization joins, active workspace checks, separate member shell and read-only project keys | Members have organization-wide reads. No per-team policy or SQL row-level security. In-flight requests can finish during revocation. |
| Secrets | API secret shown once, expiry up to 90 days, rotation and revocation. Invalid field responses omit submitted input. | Browser session storage and local profiles are sensitive. Never give integrations a launcher token. |
| Collaboration | Version conflict rejection, note history and evidence identifiers | Review notes are unredacted. A task state is a human decision, never proof of technical remediation. |
| Operations | Local approval binding, current scope checks, worker revocation and isolated recovery tests | Worker shares operator process. No mTLS fleet, high availability or remote execution isolation. |
| Recovery | Authenticated encrypted snapshots with corruption checks. Recovery creates a new database and clears sessions, keys and worker registrations. | Live and recovered databases are plaintext. Restoring old account state requires review. |
| Distribution | Checksums, dependency inventory, extracted installer smoke. Offline signed metadata verification uses provisioned public keys. | Build and archive are unsigned. No independent review, full advisory assessment, update channel or reproducible cross-platform build evidence. |

Access tests cover forbidden legacy paths, a second organization, archived workspaces, read keys, role denial, stale versions, account disabling and session logout. They do not establish resistance to all bypasses. Conduct independent security, dependency and restoration reviews before any release.
