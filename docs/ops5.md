# Local operations and learning

Use the launcher operator session for scheduling, the notification inbox and instructor reporting. Academy lessons and quizzes use each signed-in member's visible project. Running the scheduler requires a single application process.

1. Register the local worker for the current project. Registration creates an ephemeral secret in memory and records its digest. The worker details view shows heartbeat, service memory, host CPU and assignment history.
2. In Schedule configuration choose a UTC time within 90 days and a profile. Preview up to 50 distinct in-scope saved transactions. Approve only after reviewing the targets. Reserve at least three minutes between starts.
3. The calendar lists scheduled reviews and their Chakra identifiers. Pause, resume or cancel before dispatch. Running reviews support cancellation. Drain prevents dispatch and allows existing work to finish. Revoke invalidates outstanding approvals and requests cancellation.
4. The application verifies a keyed approval over the project, worker, schedule, scope, rules and selected records at dispatch. Changes invalidate approval. Missed starts beyond 60 seconds expire. A restart requires registration and fresh approvals. Chakra enforces its own concurrency, timeout and scope checks. No scheduled job makes network requests.

The Notification Center searches the latest 100 project audit events. Test notification adds a project audit event. Read markers are per operator. No external delivery, retries, alert rules or digests are implemented.

Academy includes 12 brief lessons and quizzes, plus a browser-only cookie configuration exercise using fictional data. No cookies are set. The instructor view exports counts of attempts, passed lessons and latest activity by learner ID. The quizzes allow retries and do not constitute certification.

This slice has no Redis queue, remote worker service, recurring schedules, delegated approval chain or hosted lab environment. The worker is a local capability within the launcher process. Its checks do not isolate a compromised service. See `backend/test_ops5.py` for isolated regression coverage and `PERFORMANCE_REPORT.md` for concurrency measurements.
