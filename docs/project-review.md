# SecureIT workflow review

This review covers project triage, saved evidence, external assessments and reporting. It is a source review with isolated component tests. It does not certify production readiness or compare detection accuracy.

| Workflow | Existing implementation | Change or remaining limitation |
| --- | --- | --- |
| Browser observations | browser-session.cjs and XssPanel capture scoped HTML header summaries | Header scores describe configuration. They cannot verify exploitability. |
| Traffic analysis | Traffic history, highlights, saved views and selected exports | See workbench7.md for the earlier comparison. |
| Project triage | triage.tsx provides owner, due date, status and review history | Dashboard now filters outstanding work by severity, deadline, reviewer and page. Counts include labeled synthetic records. |
| External reports | Reports5 imports sanitized SARIF and npm audit results in memory | Compare the selected report with an older import, filter changes and export grouped JSON. The last five files remain available only in this view. |
| Guidance | assessmentImport.ts maps reported CWE tags to OWASP 2021 groups and manual advice | Added 25 mappings. These are suggested classifications. Review them against application context. |
| Reporting and privacy | Reports5, reportField and privacy helpers | Comparison exports include sanitized locations and messages. Review exports before sharing. |
| Collaboration | Existing review and assignment screens | Shared report baselines, production access controls and concurrent review behavior need separate verification. |

## Reproduce the comparison

Open Dashboard → Compare reports. Load the older report first, then the newer one. Select the earlier baseline. Compare only reports with equivalent tool configuration and scope. Matching uses tool, rule and displayed location. Redaction can combine distinct locations and line changes can split a match. The highest severity represents each group. Missing observations never close a finding automatically.

The reference for interactive severity drill-down is [PortSwigger’s site-level view](https://portswigger.net/burp/documentation/dast/user-guide/reference/site-level-view). SecureIT uses project records. Burp editions and scopes differ.

## Remaining acceptance work

Use representative large projects to measure dashboard load times and memory, validate report matching against reviewed exports, and test navigation and permissions across roles. Follow the repository production readiness checklist before deployment.
