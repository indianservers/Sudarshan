# Host operations in the Phase 5 preview

## Install into a new private directory

Use a trusted, verified distribution containing backend, sdk, test-lab, frontend/dist and requirements.txt. For source builds run npm ci and npm run build under frontend first. Install Python 3.13 with venv and pip. Use an ordinary user account. Run scripts/Install.cmd on Windows or sh scripts/install.sh "$HOME/sudarshana-preview" on Linux. Equivalent command from the distribution root:

    python scripts/install5.py --destination "path to new directory" --smoke

The installer creates a private virtual environment, installs binary wheels from the configured package index and runs a test-mode check against the copied UI, bootstrap and diagnostics in a temporary database. For isolated sites configure PIP_NO_INDEX and PIP_FIND_LINKS to use an approved local wheelhouse. The --use-current-python switch skips dependency installation and permanently ties the launcher to the selected interpreter. Keep this directory at the installation path.

Run Start.cmd or ./start.sh there. Launchers default to production. Set SUD_DB to a private absolute file path outside the installation for independent data retention. Use a distinct database per mode. The application runs in the foreground on IPv4 loopback port 8765. Stop with Ctrl+C. Native wizard, host service integration, shortcuts and automatic repair or removal are unavailable. For repair, install side by side, verify the new instance against a copy of data and retain the previous installation until accepted. For removal, stop the application, preserve data, archives and external keys, then remove only the dedicated application directory.

## Backup and recovery

Provide SUD_BACKUP_KEY through an operator-managed secret store as standard base64 encoding of 32 random bytes. Save the key separately. The host operator can create AES-256-GCM encrypted full SQLite snapshots in .sudarshana-recovery/<mode> beside the database. Restrict directory ACLs to the service account. The in-memory limit is 256 MiB per snapshot. Budget several times this size in process memory. Back up external configuration and files separately.

Copy the encrypted archive to protected off-host storage before manual retention. To restore, return the original .sud file with its UUID name to the appropriate recovery directory, provide the original key and use Verify & preview. Mode, authentication, SQLite integrity, foreign keys and schema must match. Confirm Restore to new database. This writes a separate **plaintext** recovered-*.db. Stop the service, preserve the current database and copy the restored file to a new protected location. Restart with SUD_DB pointing to this copy. Verify projects, reports and user access before resuming. Recovery clears member sessions, service keys and worker registrations. Review account status and permissions before use because the snapshot may predate revocations. Revert by stopping and selecting the untouched previous database. No automatic scheduling or key rotation.

## Offline verification and diagnostics

Set SUD_LICENSE_PUBLIC and SUD_UPDATE_PUBLIC independently to base64-encoded raw 32-byte Ed25519 public keys provisioned through a trusted channel. Never place signing secrets on the client. Each JSON file contains payload (a JSON string) and signature (base64 signature over exactly the UTF-8 bytes of that string). Common payload fields are product SUDARSHANA, kind license or update and expires as an ISO date inclusive on the host clock.

License fields are organization, edition (Community, Professional, Enterprise or Academic), features (string list) and optional graceDays (0–365). Verification displays status for review only. No activation, enforcement or revocation mechanism is deployed.

Update fields are version (three decimal components), notes, schemas (array of accepted revision strings) and sha256 (lowercase hex). The browser hashes the selected package locally and submits the digest with signed metadata. This checks the selected bytes at verification time only. No automatic download, anti-rollback state or update execution. Use diagnostics to check version, schema, assessment counts, memory and disk and export a JSON snapshot. Verify a backup before switching versions. For rollback use the matching previous package and pre-upgrade database copy.


## Build and inspect a preview

After building the UI, use the pinned Python environment to run python scripts/package5.py. The script writes an unsigned preview ZIP with SHA256SUMS and a sibling ZIP digest under releases. The archive contains application source, setup scripts and built UI assets. It excludes local databases and dependency directories. Inspect the exact contents before distribution. Verify the outer digest via an independent trusted channel. Checksums alone do not authenticate publishers.

The docs/inventory directory lists pinned Python distributions and every npm lock entry including development and platform-specific packages. These files describe declared dependencies. They do not establish which code was bundled or replace third-party notices, license review or signing. Resolve all review flags before external distribution.
