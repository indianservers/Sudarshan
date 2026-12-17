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
