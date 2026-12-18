# Firefox administrative workflow checks

The combined run passed on 19 December 2026. Firefox used the built client, a loopback HTTP server, a fresh test database and a temporary browser context. A second context checked member sign-in and sign-out. The run did not use the saved dashboard or change live accounts.

Run `npm.cmd --prefix frontend run test:all` from the repository root for TypeScript, Vitest and the Firefox administrative tests. Use `npm.cmd --prefix frontend run test:admin` for Firefox only. The launcher uses the repository Python environment when available and requires the Playwright Firefox browser. Each run builds a fresh client in a temporary directory and leaves the shared dashboard build untouched.

Leave `ADMIN_CASES` unset to run all seven suites. Set it to a comma-separated selection of `base`, `enterprise`, `library`, `operations`, `training`, `integrations` and `reports` for focused runs. The base suite checks 43 screens for visible content and horizontal overflow at 1440 × 940.

| Screen | Firefox interaction and expected result |
| --- | --- |
| 59 Knowledge library | Index approved text, search and clear, import a second version from a file, delete the test library. |
| 60 Document viewer | Reindex, switch versions, confirm earlier text, delete one version. |
| 61 Local models | Save, edit and remove a synthetic Ollama configuration. |
| 62 Cloud providers | Save, edit and remove an OpenAI configuration with sample prices. |
| 63 Usage | Refresh and check the provider API response. |
| 64 Governance | Toggle and restore all three policies, open the audit log. |
| 65 Workflow designer | Test suggestions, step removal, cancellation and approval of local aggregate steps. Check execution history. |
| 66 Marketplace | Filter by category and text, install the bundled Review balance extension. |
| 67 Installed extensions | Disable and re-enable the installed extension. |
| 68 Permissions | Inspect the displayed digest, run the local aggregate, check results and uninstall. |
| 69 Gateway management | Check permission selection and disabled states without issuing a token. |
| 70 Developer integration | Reject invalid source locations and save and export a GitLab draft locally. |
| 71 Report drafts | Create, export, revise and delete a draft. Check reviewer notes in the downloaded text. |
| 72 Enterprise login | Open the login form, sign in as the temporary member in a separate context, read shared notes and sign out. |
| 73 Organization selector | Navigate to project linking and select a linked organization. |
| 74 Command center | Check the selected organization and open workspace management. |
| 75 Workspace | Link, archive and restore a test workspace. |
| 76 Team | Create a member, disable and enable the account, change roles and open sign-in. |
| 77 Role permissions | Follow Edit assignments and verify the resulting member access. |
| 78 Collaboration | Page through 51 records, select, comment and assign with a due date. |
| 79 Task board | Reject a past risk date, record future acceptance, change status, filter and recover history. |
| 80 Report designer | Validate titles and section selection, reorder and hide sections, save and recover versioned designs. |
| 81 Report preview | Recover from a simulated preview failure, inspect seven download formats and check the SARIF Findings requirement. |
| 82 Calendar | Filter and clear, resume, pause and cancel a future fixture before it runs. |
| 83 Schedule configuration | Verify the disabled state without a worker and reject an invalid record limit. |
| 84 Worker dashboard | Register an isolated worker and confirm online status. |
| 85 Worker details | Drain, resume and revoke, then check that registration is available again. |
| 86 Release policy | Reject missing, fractional and out-of-range coverage percentages. Save a valid value, refresh and reopen. |
| 87 Developer API | Check the downloaded OpenAPI schema and key duration bounds without creating credentials. |
| 88 Compliance | Create, search, switch summary filters, edit, validate evidence and expiry requirements, cancel a new control. |
| 89 Control details | Save an optional NIST control and verify the framework and mandatory flag on reopening. |
| 90 Notifications | Create a test notification, clear a search, toggle unread-only and mark read. |
| 91 License | Reject malformed JSON and verify a signed test entitlement. |
| 92 Backup | Create encrypted archives, preview, recover to a separate file and prune one temporary archive. |
| 93 System diagnostics | Refresh the local status and verify the archive count in the JSON download. |
| 94 Updates | Reject malformed JSON and verify a signed manifest against a sample package. |
| 95 Academy | Visit all 12 lessons, submit incorrect and correct answers, complete and reset the cookie exercise. |
| 96 Instructor | Download progress and check attempts and completion. |
| 97 Settings | Toggle and restore high contrast and follow five administration links. |
| 98 About | Check installation information and open diagnostics. |
| 99 First run | Open all five setup destinations and verify screen IDs. |
| 100 Organizer | Recover from malformed saved cards, edit, filter, export counts, archive, reopen and remove a temporary card. |
| 103 Preferences | Save, restore and delete a layout, reload, reorder favorites, change shortcuts, import valid and invalid files, export, reset and open editor settings. |

## Limits

These are representative workflows. The suite does not certify every button, data-dependent branch, role or external integration. Live model discovery and generation, paid calls, production signing keys, real updates, active assessments and scheduled execution are outside this run. The temporary signing keys cover only synthetic files. The test server uses HTTP. The separate Firefox HTTPS launcher has its own certificate check.
