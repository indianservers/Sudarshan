# Local extensions and developer tools

## Access and data boundary

Pages 65–70 use the authenticated project API at /api/{project}/ext. The backend reads up to 500 recent non-WebSocket traffic records and 250 recent findings before scope filtering. Only approved records, unmerged built-in assessment findings and static remediation guidance are eligible. Response bodies, headers, URLs, notes and uploaded documents are excluded. Disconnect or revoke clients before changing scope. Previously delivered results cannot be recalled. Aggregate history persists until project deletion.

## Workflows

Enter a description and choose Suggest from keywords, or manually select and order blocks by adding them in sequence. The planner recognizes comparison and remediation keywords. The backend validates at most six distinct read-only steps. Confirm the reviewed sequence before execution. Each step reads the same snapshot. Comparison uses the newest two eligible observations and reports differences in size and latency. They may concern different endpoints. Only steps and counts persist in history. These synchronous transforms have no live network operations, model calls, branching, explicit cancellation, separate execution timeout or Phase 2 network worker. No model-generated executable plans are accepted.

## SDK and registry

Install the local package with `python -m pip install ./sdk` in a development environment. The package exposes Event, Result, Extension, validate and check_result. A contract example follows.

~~~python
from sudarshana_sdk import Event, Result, check_result
event = Event("report", "test-project", (("requests", 2),))
result = check_result(Result(event.counts))
assert dict(result.counts)["requests"] == 2
~~~

The registry is a fixed bundle of three trusted first-party transformations. Installation stores a permission grant after review. Enable separately before Run. Changing a manifest digest invalidates the grant. The SHA-256 value covers the manifest only. Code signing, package downloads, third-party discovery, automatic event delivery, version updates and sandbox execution are unavailable. No supplied Python, executable manifest or extension path is loaded. The SDK contract provides no runtime isolation. Never import untrusted code in this process.

## Read-only MCP subset

In MCP Gateway Management select tools, name a client and issue a one-hour bearer credential. Copy it to the client's protected credential store. Do not use the management key. The gateway retains only a digest. Use the displayed loopback URL and JSON POST with the dedicated Authorization bearer header. The implementation follows the JSON-response path of [MCP Streamable HTTP](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports). Supported methods include initialize, notifications/initialized, ping, tools/list and tools/call. The gateway offers nine tools. They provide scoped counts, status distribution, up to 25 recent HTTP metadata records, 25 finding references and 25 remediation entries. The assessment_summary and security_coverage tools count built-in rule results on currently authorized records in the latest completed assessment. The read_http and finding_evidence tools each require exactly one id argument containing a transaction or finding UUID respectively. Both use the scoped snapshot limits above. Evidence output includes the original evidence identifier and static rule condition, excluding free-form content. Tool calls are independently checked against the client, project and granted tool set. A sample request follows.

~~~json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"project_summary","arguments":{}}}
~~~

The fixed-minute cap is 30 requests per token and the active session cap is 40 per project. Revoke in the client list to deny subsequent requests. This local subset does not offer OAuth discovery, push notifications, unrestricted search, write tools or full protocol conformance. No external assistant integration has been certified. Use only on a trusted workstation.

## Developer drafts

Choose a destination label, source location and eligible finding, confirm a local draft, then export JSON for review. References are resolved against current scoped findings. No live repository import, authenticated issue connector, remote webhook or file modification is included.

## Verification

Run `python -m pytest -q backend/test_ext4.py`. The test exercises manifest rejection, grant checks, disabled execution, workflow approval and block validation, invalid MCP credentials, project isolation, permitted reads, denied tools and immediate revocation using a disposable database.
