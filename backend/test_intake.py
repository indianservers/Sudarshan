"""Isolated production-mode contract test. Never opens an external connection."""

import os, sys, subprocess, time
from datetime import datetime, timezone


def test_ingest(tmp_path):
    db = tmp_path / "empty.db"
    for step in ("create", "read"):
        subprocess.run(
            [sys.executable, "-m", "backend.test_intake", step],
            check=True,
            env={**os.environ, "SUD_DB": str(db), "SUDARSHANA_MODE": "production"},
            timeout=25,
        )
    assert b"DO_NOT_KEEP" not in db.read_bytes()


if __name__ == "__main__":
    from .main import app, key, origin
    from .assessment import digest
    from fastapi.testclient import TestClient

    with TestClient(
        app, base_url=origin, headers={"Authorization": "Bearer " + key}
    ) as api:
        host = "qa.example.org"
        if sys.argv[1] == "create":
            rule = dict(
                host=host,
                path="/api/",
                exclude="/api/private",
                port=443,
                scheme="https",
                state="Approved",
                reference="TEST-1",
                contact="QA team",
                expires="2099-12-31",
            )
            p = api.post(
                "/api/projects", json=dict(name="Contract", rules=[rule])
            ).json()
            base = "/api/" + p
            assert (
                api.post(
                    base + "/documents",
                    json=dict(kind="finding", title="Unlinked", data={}),
                ).status_code
                == 422
            )
            evidence = api.post(
                base + "/documents",
                json=dict(
                    kind="evidence", title="Reference", data=dict(text="Analyst record")
                ),
            ).json()
            assert api.post(
                base + "/documents",
                json=dict(
                    kind="finding",
                    title="Manual",
                    data=dict(rule="Policy A", links=[evidence]),
                ),
            ).is_success
            assert api.delete(base + "/documents/" + evidence).status_code == 409
            assert (
                api.post(
                    base + "/documents",
                    json=dict(
                        kind="finding",
                        title="Manual",
                        data=dict(status="Confirmed", rule="A", links=[evidence]),
                    ),
                ).status_code
                == 422
            )
            row = dict(
                host=host,
                path="/api/data",
                method="GET",
                scheme="https",
                status=200,
                ms=34,
                protocol="HTTP/2",
                requestHeaders=[
                    ["Authorization", "DO_NOT_KEEP"],
                    ["Sec-Fetch-Site", "same-origin"],
                ],
                size=198,
                mime="application/json",
                captured=datetime.now(timezone.utc).isoformat(),
                headers=[
                    ["Set-Cookie", "user=DO_NOT_KEEP; HttpOnly"],
                    ["Authorization", "DO_NOT_KEEP"],
                    ["X-Content-Type-Options", "nosniff"],
                ],
            )

            def post(records):
                return api.post(
                    base + "/observations",
                    json=dict(records=records, authorized=True, completeHeaders=True),
                )

            for patch in [
                dict(path="/api/private"),
                dict(host="other.example.org"),
                dict(path="/api/../other"),
                dict(scheme="http"),
                dict(path="/api/data?key=x"),
                dict(headers=[]),
            ]:
                assert post([row, dict(row, **patch)]).status_code in (403, 422)
            assert not api.get(base + "/data").json()["items"]
            resp = post([row])
            assert resp.is_success, resp.text
            assert api.get(base + "/data?order=invalid").status_code == 422
            assert post([dict(row, ms=80, size=1, status=202)]).is_success
            item = api.get(base + "/data?order=slowest&limit=1").json()["items"][0]
            assert item["ms"] == 80 and item["source"] == "Imported HAR"
            assert item["protocol"] == "HTTP/2"
            assert item["requestHeaders"] == [["sec-fetch-site", "same-origin"]]
            assert item["responseHeaders"] == [["x-content-type-options", "nosniff"]]
            assert (
                api.get(base + "/data?order=largest&limit=1").json()["items"][0]["ms"]
                == 34
            )
            assert (
                api.get(base + "/data?order=slowest&limit=1&page=1").json()["items"][0][
                    "ms"
                ]
                == 34
            )
            route = base + "/reports5/policy/capture"
            body = {"site": "https://qa.example.org/api/data"}
            captured = api.post(route, json=body)
            assert captured.is_success, captured.text
            snapshot = captured.json()
            assert "DO_NOT_KEEP" not in captured.text
            assert snapshot["trafficId"] == item["id"]
            assert "H03" in captured.text and "C01" in captured.text
            assert sum(snapshot["counts"].values()) == 14
            assert (
                api.post(
                    route, json={"site": "https://qa.example.org/api/other"}
                ).status_code
                == 404
            )
            assert (
                api.post(
                    route, json={"site": "https://qa.example.org/api/private"}
                ).status_code
                == 403
            )
            plan = dict(
                title="Offline",
                source="Traffic",
                profile="Recorded",
                ruleIds=["H03", "C01", "C02", "D01"],
            )
            token = api.post(base + "/assess/preview", json=plan).json()["token"]
            j = api.post(
                base + "/assess/start",
                json=dict(plan=plan, approval=dict(approved=True, token=token)),
            ).json()
            for _ in range(50):
                time.sleep(0.08)
                if api.get(base + "/reports/" + j).is_success:
                    break
        else:
            p = api.get("/api/projects").json()[0]["id"]
            base = "/api/" + p
            j = api.get(base + "/assess").json()["assessments"][0]["id"]
        data = api.get(base + "/reports/" + j).json()
        report = data["report"]
        assert data["sha256"] == digest(report)
        assert report["counts"] == {"Passed": 2, "Observed": 1, "Partial": 1}, report
        assert (
            report["mode"] == "production" and report["records"][0]["synthetic"] is None
        )
        assert report["records"][0]["checks"][1]["finding"]
        assert "DO_NOT_KEEP" not in str(data)
        assert api.get("/api/unknown/reports/" + j).status_code == 404
        if sys.argv[1] == "create":
            ids = post(
                [dict(row, method="POST", numericId=True), dict(row, method="POST")]
            ).json()
            record = api.get(base + "/astra/record/" + ids[0]).json()
            assert record["requestHeaders"] == [["sec-fetch-site", "same-origin"]]
        assert api.get(base + "/astra/post-count").json() == dict(
            total=2, checked=1, matches=1
        )
        if sys.argv[1] == "read":
            from .db import engine
            import json

            ident = report["records"][0]["checks"][1]["finding"]
            with engine.connect() as c:
                finding = json.loads(
                    c.exec_driver_sql(
                        "select data from documents where id=?", (ident,)
                    ).scalar_one()
                )
            update = dict(
                status="Confirmed",
                links=finding["links"],
                severity=finding["severity"],
                confidence=finding["confidence"],
                reason="Reviewed primary record",
                reviewer="QA",
            )
            review = base + "/review/" + ident
            assert api.post(review, json={**update, "reviewer": ""}).status_code == 422
            assert api.post(review, json=update).is_success
            assert api.post(
                "/api/projects?p=" + p, json=dict(name="Revoked", rules=[])
            ).is_success
            assert api.post(review, json=update).status_code == 403
            for port in [8878, 8000]:
                local = dict(
                    host="127.0.0.1",
                    port=port,
                    scheme="https",
                    path="/",
                    state="Approved",
                    contact="QA",
                    reference="DEV",
                    expires="2099-01-01",
                )
                assert api.post(
                    "/api/projects?p=" + p, json=dict(name="Development", rules=[local])
                ).is_success
                observed = dict(
                    host="127.0.0.1:" + str(port),
                    scheme="https",
                    path="/",
                    method="GET",
                    ms=10,
                    size=10,
                    mime="text/html",
                    captured=datetime.now(timezone.utc).isoformat(),
                    headers=[["content-type", "text/html"]],
                    status=200,
                )
                result = api.post(
                    base + "/observations",
                    json=dict(
                        authorized=True, completeHeaders=True, records=[observed]
                    ),
                )
                assert result.status_code == (403 if port == 8878 else 200)
                if result.is_success:
                    history = api.get(base + "/data").json()["xssHistory"]
                    assert history[0]["controls"] == ["Enforced CSP header absent", "nosniff absent"]

            from .db import engine, insert, now
            from .browser_diagnostics import save_diagnostics

            with engine.begin() as c:
                record = insert(
                    c,
                    p,
                    now(),
                    "127.0.0.1:8000",
                    "/page",
                    "GET",
                    200,
                    15,
                    40,
                    "text/html",
                    "",
                    direction="Browser",
                    scheme="https",
                )
                c.exec_driver_sql(
                    "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    record,
                )
                save_diagnostics(
                    c,
                    record,
                    dict(
                        headerCount=4,
                        encoding="br",
                        cache="private",
                        cookies=1,
                        secure=1,
                        httpOnly=1,
                        partitioned=0,
                        lifetime=0,
                        strict=0,
                        lax=1,
                        none=0,
                        other=0,
                    ),
                    controls=dict(nosniff=True, policy="single", directives={"script-src": ["'unsafe-inline'"]}),
                )
            browser_rows = api.get(base + "/data?path=/page").json()["xssHistory"]
            assert browser_rows[0]["controls"] == ["Review unsafe-inline keyword"]
            policy = base + "/reports5/policy"
            result = api.post(
                policy + "/capture", json={"site": "https://127.0.0.1:8000/page"}
            ).json()
            assert result["diagnostics"]["HttpOnly"] == "1"
            with engine.begin() as c:
                c.exec_driver_sql("delete from traffic where id=?", (record[0],))
            engine.dispose()
            history = api.get(policy, params={"site": "https://127.0.0.1:8000/"}).json()
            report = api.get(policy + "/" + history["records"][0]["id"]).json()
            assert report["diagnostics"] == result["diagnostics"]
            assert report["source"] == "diagnostics"
