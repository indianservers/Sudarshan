# Phase 6 · deterministic workbench review

The browser executes these deterministic transformations locally. The project API supplies stored records and persists explicitly saved sessions. No model or new network client is involved.

| Route | Data and service | Status and changes | Remaining limits |
| --- | --- | --- | --- |
| 18 Decoder Studio and 26 Security Toolbox | toolLogic.ts and recipe8.ts, project documents for saved recipes | Partially verified. Fixed dropped UTF-8 BOM, single-byte whitespace decoding, stale file and auxiliary input results, overly permissive JWT field checks and deep JSON expansion. | Text input and recipe stage output limited to 128 KiB. Gzip input is Base64 and decompressed text is bounded. XML uses browser DOMParser and xml-formatter. JWT inspection checks compact structure only. |
| 19 Diff Intelligence | toolLogic.ts and utilities.tsx, GET /api/{p}/data for traffic page, project documents for saved comparisons | Partially verified. Header-only mode now excludes body, compares names case-insensitively and preserves repeated header order. Added body-only mode and comparison of recorded durations and sizes. | Duration and size refer to selected stored rows independently of pasted messages. Content-Length compares as a header value. Raw text delta measures UTF-8 bytes. Similarity is the share of unchanged UTF-16 units in normalized diff chunks. JSON compares parsed values with optional key sorting. Duplicate object keys and unsafe integers may lose precision. |
| 20 Token Analyzer | Local memory, stats in toolLogic.ts | Partially verified. Input changes now invalidate old metrics and UI explains sample bias. | Nonempty lines only. Position counts cover 24 Unicode code points. Entropy pools characters and does not measure token unpredictability. Chi-square is descriptive against the observed alphabet with a minimum expected count of five. |

## Executed checks

Running npm.cmd test in frontend produced 45 passing tests across 16 files during this work. Five new tests in src/toolsPhase6.test.ts exercised independent decoding vectors, GZIP, SHA-256, chained transformations, JSON depth rejection, JWT structure, HTTP separation, repeated fields, timing and missing sizes, key sorting, arrays, character/word/line edits and Unicode token counts. Existing toolLogic tests cover round trips including non-ASCII text. These results verify sampled calculations only. They do not certify the new browser controls, XML formatting, all malformed inputs or end-to-end data provenance. Release sign-off remains pending.

## TLS Inspector, route 42

The browser parses a single public PEM file locally. **Cross-check public PEM** sends only the parsed leaf, re-encoded as PEM, to the authenticated management endpoint POST /api/{p}/cert6. The existing management middleware gates access and the endpoint checks project existence. It returns subject, issuer, validity against the server clock, SHA-256, DNS and IP alternatives. No database writes or outbound connections occur. Host matching remains a browser text comparison. A fingerprint match does not verify chain trust, hostname validation by a TLS stack, revocation, protocol or cipher.

backend/test_cert6.py passed one isolated API test covering generated in-memory certificates, date boundaries, fingerprint, DNS/IP alternatives, project denial, malformed PEM, oversize and private-key rejection without echo. This test used an isolated router. The subsequent verification6 Chrome run cross-checked the local lab leaf through the management server and matched the browser fingerprint. Remote chain validation remains unverified.
