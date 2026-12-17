# Workbench comparison and 30 additions

These recommendations extend the two previous batches in [workbench 7](workbench7.md) and [workbench 8](workbench8.md). The links below identify the PortSwigger workflows used for comparison. Some additions adapt those workflows to local review or add Sudarshana-specific conveniences. Each numbered entry describes what the preview implements.

## Review Organizer

[Burp Organizer](https://portswigger.net/burp/documentation/desktop/tools/organizer) and [collections](https://portswigger.net/burp/documentation/desktop/tools/organizer/collections) provide a separate space for interesting requests. Previously, Traffic History annotations stayed on individual records. Pick records in Traffic History and choose **Send to Organizer**.

1. Add selected records to a deduplicated review inbox.
2. Route cards to named collections and filter by collection.
3. Rank work across four priority levels.
4. Record a reviewer and UTC due date, then filter overdue work.
5. Keep a timestamped review journal.
6. Tag cards and narrow the queue by tag.
7. Archive completed reviews and reopen them.
8. Export aggregate handoff counts for priority, ownership and deadlines without identifiers or notes.

Up to 500 cards are stored in this browser per mode and project. Each snapshot keeps the record ID, host, path without query or fragment, method, status and timestamp. Paths and notes can contain sensitive data. Remove cards separately when deleting source evidence. Owners are labels, with no account assignment or notification service.

## Message Inspector

[Burp Inspector](https://portswigger.net/burp/documentation/desktop/tools/inspector) supports structured message review. Existing history views and the standalone Decoder left analysts switching tools for pasted messages. Paste a sanitized HTTP message and choose **Inspect locally**.

9. Separate the start line, headers and body while retaining repeated header fields.
10. Inventory query and URL-encoded form parameters, including repeated keys.
11. Inspect multipart field metadata and sizes.
12. Review cookie names and response cookie attributes.
13. Expand structured JSON by JSON Pointer.
14. Compare the declared content length against UTF-8 body bytes.
15. Decode a selected text fragment without changing the original message.
16. Copy a counts-only summary without raw field contents.

The input and selection are visible. Masking applies to derived fields. The 128 KiB text editor normalizes line endings, so byte counts can differ from the wire. It does not reconstruct compressed or chunked bodies.

## Sequence Lab

[Burp Sequencer tests](https://portswigger.net/burp/documentation/desktop/tools/sequencer/results/tests) informed this extension to the existing aggregate randomness view. Choose **Load test pattern** or supply 4 to 4,096 ordered synthetic binary rows of equal width from 1 to 64 bits within the editor limit.

17. Select a contiguous sample window.
18. View the proportion of ones at each bit position.
19. Count runs and measure the longest run.
20. Change the lag for correlation between rows.
21. Inspect all four binary transition counts.
22. Compare the first and second halves for frequency drift.
23. Download a CSV of per-position statistics and window settings.

Use synthetic exercises only. Statistics describe the supplied pattern. They do not establish token security. The lab does not collect live sessions.

## Workspace preferences

[Burp UI settings](https://portswigger.net/burp/documentation/desktop/settings/ui) and [configuration library](https://portswigger.net/burp/documentation/desktop/settings/library) informed these additions to existing tabs and editor preferences. Open **Workspace preferences** from the sidebar.

24. Pin and reorder up to eight favorite sidebar tools.
25. Assign nine navigation shortcuts using Alt + Shift and a top-row digit.
26. Select a project startup tool or resume the last active tool.
27. Scale the workspace from 90% to 120% in ten-point steps.
28. Save and restore up to twelve named tab layouts with order and pins.
29. Reopen tools from a fifteen-item history or use Ctrl+K for the latest closure.
30. Export, preview and apply versioned JSON preferences with mode and tool validation.

Settings are local to this browser and project. Layouts omit the preferences tab. Reopening restores tools only, so save edits before switching. Preference files contain favorite and shortcut IDs, startup choice and zoom. They exclude layouts, evidence and editor contents.

## Reproduce verification

Run npm.cmd --prefix frontend test and npm.cmd --prefix frontend run build. From the repository virtual environment run python -m pytest -q backend and python scripts/browser_regression.py organizer9 workspace9. The Chrome checks use isolated fixtures and exercise the review queue, summary redaction, CSV generation, preference round-trip, keyboard navigation and tab restoration. No remote website is required.
