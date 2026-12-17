# Sudarshana user manual

## Start a review

1. Follow the [installation guide](release5.md). Use the private tab opened by the installed launcher for administration. Opening the bare local address in a separate browser profile shows member sign-in. Check the mode label before entering data.
2. Create a project with a descriptive name. Record authorization in Target Scope with the exact scheme, host, port, path prefix and expiry. Keep exclusions separate. Scope rules do not grant legal authorization.
3. In production mode, use HTTP Inspector to import approved HAR metadata. Inspect the recorded request origin, response metadata and timestamps. Use Traffic History to narrow the rows. Treat archives as sensitive even after removing credentials. No remote requests are sent by this workflow.
4. In Security Intelligence choose New Assessment, select stored traffic, review the proposed inputs and approve. Check coverage and evidence before accepting results. Missing input is a reason to obtain better evidence. In demo mode use the [local workbench walkthrough](../README.md) for request editing, comparison and WebSocket fixtures.
5. Review results in Vulnerability Center. [Optional model configuration](providers4.md) describes the assistant. Review suggested text manually. Keep external providers disabled for restricted projects.

See [HTTPS evidence and configuration checks](verification6.md) for the controlled lab and recorded navigation graph.

[History, maps and comparison](workbench7.md) · [Project search, WebSocket review, Decoder and bulk review](workbench8.md)

## Work with a team

The Enterprise group opens Command Center. Use the screen selector to reach all operator pages. Organization selection filters dashboard totals only. The project picker controls editing. Activity is a UTC histogram of finding record timestamps, not a history of risk scores.

Open Finding collaboration workspace and filter by rule or severity. Select a record, then add a review note. For assignments select an active owner and due date. Reviewers may change task status. Risk acceptance requires a future expiry and returns to Review after expiry. Closing a task leaves the assessment evidence and technical status unchanged. If a record changed during editing, refresh and inspect the latest history before submitting again. Boards show the current page of up to 50 items. Only the latest 50 events per record are displayed.

[Design and export a report](reports5.md), [review scheduled work and take Academy lessons](ops5.md), or inspect the [screen gallery](phase5/README.md). Sign out of member accounts when finished. Close operator tabs and stop the local process when leaving the workstation.

## Review and workspace tools

See the [30 additions and verification guide](workbench9.md) for Review Organizer, Message Inspector, Sequence Lab and Workspace preferences.
