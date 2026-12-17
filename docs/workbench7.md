# Ten workbench improvements

Comparison performed on 18 December 2026 against PortSwigger’s desktop documentation. This review covers offline analysis and operator productivity. The choices prioritize repeatable triage, review of saved evidence and local editing. These are independent implementations with narrower scope than the complete commercial suite.

| # | Earlier limitation | SUDARSHANA workflow | Reference |
| --- | --- | --- | --- |
| 1 | Only one saved filter | Traffic History → Save view. Name, restore, replace or remove a filter preset. | [History filters](https://portswigger.net/burp/documentation/desktop/tools/proxy/http-history/filter-settings) |
| 2 | Bookmark and note without color groups | Select rows, apply one of five highlights, then filter this page by color. Clear removes highlights. | [History annotations](https://portswigger.net/burp/documentation/desktop/tools/proxy/http-history) |
| 3 | Limited control over exported records | Select specific rows on the current page and choose Picked JSON. Metadata includes paths, timings and highlights. Bodies and notes are omitted. | [History workflows](https://portswigger.net/burp/documentation/desktop/tools/proxy/http-history) |
| 4 | Each encoding layer needed manual interpretation | Decoder Studio → Smart decode. Review up to eight suggested URL, HTML, hex or Base64 family layers. Apply the desired stage explicitly. | [Decoder](https://portswigger.net/burp/documentation/desktop/tools/decoder) |
| 5 | Text transformations alone could not edit arbitrary bytes | Decoder Studio → Edit hex. Enter complete hex pairs. Apply valid UTF-8 to the text editor or save raw bytes. | [Decoder](https://portswigger.net/burp/documentation/desktop/tools/decoder) |
| 6 | Binary metadata did not show byte changes | Diff Intelligence → Compare bytes. Compare encoded text or load two files. Inspect offsets, ASCII and aligned hex. | [Comparer](https://portswigger.net/burp/documentation/desktop/tools/comparer) |
| 7 | Text panels could drift apart | Enable Link scrolling. Navigate by change number or step through byte differences. | [Comparer](https://portswigger.net/burp/documentation/desktop/tools/comparer) |
| 8 | Graph traversal alone made it hard to isolate records | Drishti Discovery → All records. Combine URL substring, method, status class and content type. Export matching unique URLs. | [Site map filters](https://portswigger.net/burp/documentation/desktop/tools/target/site-map/site-map-filter) |
| 9 | No reverse lookup from a recorded page | Find references shows both incoming and outgoing saved links. Inspect moves to the related record. | [Site map](https://portswigger.net/burp/documentation/desktop/tools/target/site-map) |
| 10 | No before-and-after map comparison | Compare periods takes a UTC cutoff. Compare the latest record per method and URL on each side, filter one-sided or changed rows and export JSON. | [Compare site maps](https://portswigger.net/burp/documentation/desktop/tools/target/site-map/comparing) |

## Interpretation and privacy

Views and highlights are browser-local, keyed by project. They are outside server backups. Avoid saving secrets in filter queries or sharing browser profiles. Review hosts and paths before sharing exports. Color filtering and selection apply to the current history page.

Smart decoding is heuristic. Inspect each preview. Binary editing and comparison accept up to 128 KiB per input. Large edit distances or computation time can stop byte comparison. Binary files remain in the browser. Linked scrolling follows relative position, which may differ from semantic line alignment.

Recorded maps use [the existing scope and input bounds](verification6.md). The comparison applies those limits separately to each period and uses the current approved scope. The cutoff second belongs to the later period. Comparison considers status, MIME type and recorded size only. Equal metadata does not prove equal content. A page seen on one side only does not establish removal or access denial. Metadata-only HAR rows do not supply links. The map tools issue no requests to recorded hosts.

## Regression commands

Run from the repository root with pinned dependencies, a local Chrome installation and the project Python environment active.

    python -m pytest -q backend
    npm --prefix frontend test
    npm --prefix frontend run build
    python scripts/browser_regression.py verification6 history7
    python scripts/browser_regression.py production phase2

The isolated browser checks use temporary projects. The comparison test covers scope expiry, changed status and size, one-sided entries and invalid cutoffs. The UI test covers linked scrolling, byte navigation, layer application, hex editing, references, filtering, period comparison and selected metadata export.
