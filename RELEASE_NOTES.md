# 1.0.0 preview

[Second workbench update](docs/workbench8.md) adds scoped project search, watched results, recorded WebSocket review, portable recipes and bulk finding review. The updated test suite passed 33 backend and 28 frontend tests. Browser checks include a two-session watch test.

[Ten workbench improvements](docs/workbench7.md) cover history organization, offline decoding, byte comparison and recorded maps. That build passed 33 backend and 21 frontend tests plus browser workflows.

The preceding preview included [validated local HTTPS navigation, a stored link graph and fixture regression checks](docs/verification6.md). Verification included 33 backend tests, 17 frontend tests and isolated production, HTTPS and UI browser suites. Remote interception and active vulnerability scanning remain unsupported.

Adds 28 operator views, local member sign-in, project summaries, task history, report exports, compliance records, single-host scheduling, lesson tracking, service keys, backup recovery and offline metadata verification.

Back up each database before launch. Schema advances from v10 to v13. Use separate data files per mode. The source defaults to demo. The source installer and container recipe default to offline production mode. Existing demo container data remains at its previous path. Member accounts start empty.

This is an internal evaluation build. See [release gates](RELEASE_READINESS.md) before considering distribution.

## Review and workspace tools

See the [30 additions and verification guide](docs/workbench9.md) for Review Organizer, Message Inspector, Sequence Lab and Workspace preferences.
