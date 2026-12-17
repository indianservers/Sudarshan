# Ten more workbench improvements

This second comparison focuses on recorded project data and extends the [first ten improvements](workbench7.md). The PortSwigger links explain the reference workflows. The implementations below have their own scope and limits.

## Project search

1. **Cross-tool search.** Open Ctrl+K, enter text and select Search project records. Choose HTTP, Findings or both. Select a hit to open Request Inspector or Finding Workspace. This complements the single traffic filter. See [project search](https://portswigger.net/burp/documentation/desktop/tools/search).
2. **Field and pattern matching.** Choose URL, metadata, notes, HTTP body or finding evidence. Match case, exclude matches or use a JavaScript regular expression. A dedicated worker runs patterns with a 1.3 second limit per page. The preview highlights the first match per record. See [Locator options](https://portswigger.net/burp/documentation/desktop/tools/locator/configuring-searches).
3. **Watch for new matches.** Enable the watch option and run Search. Each pass starts ten seconds after the previous pass completes. New matching IDs are marked for one refresh. Stop retains displayed hits. Closing the window ends the search. See [search windows](https://portswigger.net/burp/documentation/desktop/tools/search).

The launcher operator can search the latest 1,536 inserted records per source before scope filtering. Only eligible records enter the browser. Each field is limited to 8,192 characters and the window displays up to 250 matches. Searches use current scope on each page. Exclusion only applies to the examined content. A negative result cannot establish absence across the entire archive. WebSocket frames use their own inspector. No search runs against a target website.

## Recorded WebSocket review

4. **Direction and conversation filters.** In WebSocket Inspector narrow the loaded frames by recorded session and Sent or Received. See [WebSocket history filters](https://portswigger.net/burp/documentation/desktop/tools/proxy/websockets-history/filter-settings).
5. **Payload navigation.** Enter a case-insensitive substring, then use Previous match and Next match to inspect highlighted context and the formatted payload.
6. **Filtered transcript export.** Choose Export transcript and confirm. The oldest frame appears first in the JSON. Review files privately because they include message bodies. The three controls apply only to the loaded page. Compare [WebSocket history](https://portswigger.net/burp/documentation/desktop/tools/proxy/websockets-history).

## Decoder Studio

7. **Portable recipes.** Export ordered transformations as versioned JSON, then import the file into another session. Only operation names and enabled flags are exported. Inputs, results and secrets are excluded. Import accepts up to ten supported steps in a 4 KiB file.
8. **Step previews.** Toggle steps without removing them and select Transform. Expand individual previews to locate an unexpected result or identify a failed step. See [Decoder recipes](https://portswigger.net/burp/documentation/desktop/tools/decoder).

## Vulnerability Center

9. **Bulk review.** Select filtered findings and open Bulk review. Change status, reviewer or due date, enter a reason and confirm. Blank values preserve stored settings. Each update saves separately. After an interruption check the successful count, refresh, then select only outstanding records.
10. **Cross-finding activity.** Expand Finding activity to review retained changes across filtered findings, narrow by event type and export JSON. The export includes decision reasons. Protect it as project data. These features extend [issue review](https://portswigger.net/burp/documentation/desktop/running-scans/results/issues) with local assignment and decision history.

## Verification

Run the developer guide build and test commands followed by the browser suite below. Use disposable test data. The second browser session changes a reviewer to exercise the watch feature.

    python scripts/browser_regression.py review8 verification6 history7 phase2
