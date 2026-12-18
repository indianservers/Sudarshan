# HTTPS evidence and configuration checks

## Controlled tests

Use a disposable test or demo project. Choose Setup wizard, set up the local lab, approve its scope and select Start lab. In Security Intelligence select Run lab checks and approve. Five fixed responses are evaluated against ten expectations. Expand a row for the expected value, actual value and traffic ID. The HTML fixture intentionally exercises the missing nosniff case. No result here describes a customer deployment.

In HTTPS Lab approve both local sites and start them. Verify both sites uses the application’s own TLS client. It validates the temporary issuer, IP identity and leaf fingerprint. It fetches each home page and follows only its declared fixture link, with redirects and environment proxies disabled. It never installs a CA or changes the system trust store. The resulting four responses have traffic identifiers linked to the History records. Export the last check before navigating away for the protocol, cipher, certificate fingerprint, response lengths and SHA-256 body digests. History and the completion audit persist. The detailed TLS view is transient. A failed run can leave partial traffic history. Stop the sites after the exercise.

The browser test separately verifies an untrusted Chrome rejection and Firefox access using a disposable fixture profile. The servers log responses at their own endpoints. There is no transparent third-party HTTPS interception or remote testing.

## Recorded link traversal

Open Drishti Discovery and choose a starting record and depth. Recorded URLs are deduplicated by method and URL using the latest record. Only links to existing approved GET records are traversed. The exported JSON contains the bounded graph and reachable depths. A null depth means that the selected traversal did not reach that record. Imported metadata without HTML bodies can show pages but cannot establish an HTML navigation path.

Bounds are 5,000 recent HTTP records, 500 unique page and method pairs, 100 HTML documents, 32,768 characters and 128 references per document, 1,000 edges and 20 levels. The parser excludes query links and unsupported URL forms. An empty or partial graph is not proof of complete coverage. No network requests to recorded hosts are made.

## Regression

Run the backend suite and build the UI as described in the developer guide. Run the following from the repository root with the project Python environment active.

    python scripts/browser_regression.py production https verification6

The production test uses a fictional HAR and checks that lab operations are rejected. Browser tests use isolated ports and temporary databases. The fixed loopback walk has a three-second cooldown and eight-second timeout. Lab checks require a running lab and approved scope. Neither operation supports arbitrary targets.

## Website assessments

Open Security Intelligence and choose Professional Report Designer in the Workbench screen menu. Under Website assessments, enter the HTTP or HTTPS base URL for one deployment. For example, localhost ports 3000 and 8000 have independent histories. The scheme, host, non-default port and path identify an app. Use a consistent trailing slash for non-root paths. Credentials, fragments and query parameters are rejected.

Select **Save URL report** to record only the requested scheme, hostname, port and path. This option requires no integration. It makes no connection, so all 14 deployment controls remain Unknown. The report explains the missing evidence and provides conditional guidance. Open Website history to retrieve earlier reports or download JSON and text copies.

For a configuration comparison, expand Manual settings and file import. Select the effective settings from your deployment configuration, or download the JSON template. Fill the settings object using exact strings from the corresponding choices arrays. Keep unsupported or unverified entries null. Import replaces the draft. The choices in an uploaded file cannot override the server baseline. Never include raw cookies, keys or passwords.

A minimal partial evidence file has this shape. Use actual values from the deployment.

```json
{"site":"http://localhost:3000/","settings":{"mime":"nosniff"}}
```

Select Compare and save review. The first save registers the URL in this project. Each save retains a separate snapshot with a timestamp, baseline version, all 14 outcomes, suggested actions and changes from the previous snapshot for that URL. A change to Unknown means evidence is missing. Review again copies the saved declarations, so update them before saving. Website history filters the saved reports. Earlier reviews without a URL remain under Legacy reviews.

The URL identifies evidence and is never contacted. A baseline match describes the declarations only. JSON and text exports can include internal URLs. Keep the project database backed up. Deleting a project removes its review history.

### URL-only reviews for participating local apps

Install the Python SDK into the app environment with `python -m pip install "C:\Indian Servers\SecureIT\sdk"`. Open Optional app declaration in Website assessments to copy the project ID. Use the same local account or configure SUD_POLICY_DIR on both processes to point to a private shared directory. Only trusted publishers should have write access. Declarations are local files without signatures.

Call the publisher after the app loads its effective configuration, on configuration changes and at least daily for long-running apps. For example, a Python app using Flask configuration keys can publish its session policy directly from its settings.

```python
import os
from sudarshana_sdk.policy import publish

def publish_session_policy(app):
    settings = {}
    for key, field in [("SESSION_COOKIE_SECURE", "secure"),
                       ("SESSION_COOKIE_HTTPONLY", "httpOnly")]:
        value = app.config.get(key)
        if isinstance(value, bool):
            settings[field] = "Enabled" if value else "Disabled"
    same_site = app.config.get("SESSION_COOKIE_SAMESITE")
    if same_site in ("Strict", "Lax", "None"):
        settings["sameSite"] = same_site
    if settings:
        publish(os.environ["SECUREIT_PROJECT"], os.environ["APP_BASE_URL"], settings)
```

Set SECUREIT_PROJECT to the project ID and APP_BASE_URL to the canonical URL, including any port and app path. The example covers session settings only. Merge additional deployment declarations into the same settings dictionary before publishing. The SDK constant CHOICES lists the accepted values for all 14 fields. Publish only settings known to the app or its deployment pipeline. Each publication replaces the previous declaration for that URL and project.

Enter the URL and press Collect and review. SecureIT saves a report only when a valid declaration exists from the last 24 hours. The timestamp identifies when the app published its configuration. This workflow does not establish whether the app is running or whether a proxy changed its effective policy.

### Review recorded response

Enter an approved URL and choose Review recorded response. The dashboard selects the newest saved response in the current project matching the scheme, hostname, port and path. A missing or out-of-scope record produces no new report. The response timestamp and record ID distinguish the capture from the later report creation time.

Older browser navigation, AJAX and POST records provide transport and status only. An HTTP or HTTPS response does not establish redirect enforcement, certificate validity or the minimum TLS version. Existing imported HAR records can also carry earlier rule outcomes for response headers, cookies, wildcard origins and framing. Recorded means evidence exists for a related check. It is not a deployment-wide pass. Unknown means no applicable saved result exists. The dashboard does not combine old header results with newer navigation records or contact the app.

Use Website history to reopen the saved snapshot. JSON and text downloads include conditional remediation guidance. Treat exported internal URLs as private even after automatic redaction.


### Automatic browser diagnostics

Open the built-in browser for an approved loopback origin. In Professional Report Designer, expand Website assessments and select that origin in Website history. The browser automatically saves a separate summary for each completed main-frame navigation, fetch/XHR request and POST it records. The history list refreshes every ten seconds on its first page while no report is open. Select a summary to download JSON or text. No publisher or archive import is needed.

The summary includes response status, transport scheme, timing, body size, media category, header count, encoding and one cache directive when available. Each Set-Cookie field counts once. Secure, HttpOnly, Partitioned, explicit lifetime and SameSite counts describe response instructions. Repeated and deletion instructions count too. These figures cannot establish cookie acceptance, session identity or whether a deployment is secure.

Snapshots exclude raw headers, names and values of cookies, bodies, query strings and request paths. Normal traffic history separately retains approved paths. Snapshots persist in project storage even after traffic cleanup, until the project is removed. Exact-path reviews can include the corresponding summary while the traffic record remains available. Existing captures are not backfilled.

### Performance sessions for owned internal applications

1. Add the HTTP or HTTPS host, port and base path to Target Scope in the appropriate project. Use an Approved entry with current dates. Provide the owner, authorization reference and expiry where required. Your computer must already be able to reach the site.
2. In Traffic History, select the site from Browser site. Choose Open performance browser for an internal hostname, private IPv4 address or approved subpath. Select the link in the temporary Firefox window to start. The launcher does not visit the target automatically.
3. Browse normally in the original tab. A completed top-level navigation within the selected origin and base path creates a timing snapshot. Other origins, excluded paths and expired approvals do not contribute to the history. Sign-in redirects on other origins may still occur in Firefox.
4. In Website history select the configured site and open a Page load timings entry. Download text or JSON. The saved base path identifies the app. Request paths beyond that base, query strings, names of certificate subjects, bodies, credentials and raw headers are excluded from the performance snapshot.

Timing fields are optional. They include network request duration, DNS, connection setup, TLS handshake, request to first byte and response transfer. Connection setup can include TLS, so do not add the phases. Reused connections may have no new handshake. Certificate dates are UTC. The negotiated TLS protocol describes one connection. The browser does not enumerate service capabilities. App navigation timing excludes rendering, SPA-only route changes and background requests.

The snapshot compares the most recent 100 recorded navigations for the same project and base URL, including the current one. Change and median appear after two samples. The nearest-rank 95th percentile appears after 20. Earlier reports retain the comparison as it was at the time of capture.

Use a certificate chain trusted by the temporary Firefox session. Untrusted certificates are not bypassed. The optional PEM workflow is specific to constrained loopback certificates. The bundled HTTPS lab on port 8880 requires explicit selection. It is off by default.

For an isolated regression test, run `.venv\Scripts\python.exe -m scripts.check_page_performance` from the repository root. This exercises a real loopback TLS connection with a disposable Firefox profile, verifies rejection without trust and checks timing persistence in a temporary database. It does not contact a private deployment.
