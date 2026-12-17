# SUDARSHANA Enterprise 1.0.0 preview

**Release held.** This iteration adds 28 operator screens and a restricted local member application. Source, migrations, built UI, installation scripts and documentation are included in the preview ZIP. This is an offline evaluation environment. The [release decision](RELEASE_READINESS.md) lists remaining gates.

## Executed verification

| Test | Observed result |
| --- | --- |
| Python backend | 31 passed. One Starlette test-client deprecation warning. Includes migration round trip, tenant scope, case version conflict, role and key checks, backup recovery, report formats, worker workflow and SDK contracts. |
| Frontend | TypeScript and Vite build succeeded. Vitest passed 17 tests across five files. Bundler emitted dependency directive warnings. |
| Legacy browser checks | Production fixture contract, core screens, Phase 2 workbench, Phase 3 assessments and Phase 4 screens passed on disposable copies. |
| Local HTTPS | Two local sites returned 200 for root, catalog and forecast routes. Both ports were reusable after deletion. This test covers fixture observation only. |
| Phase 5 Chrome | All 28 pages opened. Project linking, account creation, review note, PDF download, schedule approval and cancellation, gate save, control entry, test notification, quiz submission, member login, reading the note and logout were exercised. No uncaught page errors in the operator run. |
| Windows install | Fresh virtual environment with pinned binary wheels passed UI, bootstrap and diagnostics checks using a disposable test database. Archive verification also uses a temporary install with the existing interpreter. |
| Performance | 100,000 transactions, 1,000 paths, 10,000 finding documents, 50 concurrent lesson reads and two concurrent local reviews. See [measurements](PERFORMANCE_REPORT.md). |

The browser tests exercise selected workflows. Opening every screen does not verify every control. The fresh environment installation was exercised during development. The final archive smoke check reuses installed dependencies. No public sites or customer systems were assessed.

## Review materials

- [Screen captures](docs/phase5/README.md), [feature matrix](PRODUCT_FEATURE_MATRIX.md), [known limitations](KNOWN_LIMITATIONS.md) and [security review](SECURITY_REVIEW.md)
- [User manual](docs/user5.md), [administrator manual](docs/admin5.md), [developer guide](docs/developer5.md) and [release notes](RELEASE_NOTES.md)
- [CycloneDX inventory](docs/inventory/sbom.cdx.json), [license inventory](docs/inventory/licenses.csv) and [collected notices](docs/inventory/THIRD_PARTY_NOTICES.txt)

The inventory includes 223 declared package/version entries. Colorama, pathspec, pytokens and SciPy need manual license classification. Notices reflect available local package files and do not constitute a completed redistribution review.
