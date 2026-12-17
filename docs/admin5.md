# Operator manual

Follow [installation, keys, recovery and rollback](release5.md). Use a private workstation, restricted filesystem permissions and a separate browser profile for each role. The desktop process binds to 127.0.0.1:8765. Keep it on loopback. Do not publish it through a reverse proxy. The launcher token grants unrestricted local administration. Keep it out of tickets and shell history. Stop and restart with a new secret after exposure.

## Provisioning

1. Select a project, open Workspace management and enter organization, unit, workspace and brand. Exact names reuse the existing hierarchy. Brand is stored metadata. The first link is permanent in this preview. Check spelling and client identity first.
2. Under Team management choose the organization, team label, unique login, password and role. Provision credentials privately. Each enabled member can read findings for every active linked project in that organization and use Academy. Team labels do not restrict access. Separate unrelated clients into distinct installations. Organization owners still need the launcher for administration.
3. Open the bare local URL in a private profile and confirm the expected project list. Role and permission management lists effective actions. Disabling an account or editing a role invalidates sessions. To replace lost credentials disable the account and issue a new login. No SSO, MFA, directory sync or self-service recovery is configured.
4. Archive a workspace to pause scoped visibility for all its projects. Restoring it restores visibility for valid credentials. Revoke API keys separately. The operator retains access throughout. Archive does not stop scheduled work. Drain and revoke workers separately using [the operations guide](ops5.md).
5. Set an external backup key before enabling backups, verify a recovery copy and rehearse rollback. Use diagnostics to capture schema, resource and job counts. Review Activity Logs and the project notification inbox. Export operational records to protected storage. Local logs have no tamper-proof retention.

## Troubleshooting

If sign-in fails, verify the account, mode and local server. Allow a minute after repeated failures. Restarting with a different mode requires a different database. A stale worker needs registration and new approval. If a database migration fails, stop the application and preserve the database and its side files for investigation. Use the prior application and its matching backup. Never manually mark a migration complete.
