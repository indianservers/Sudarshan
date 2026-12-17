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
            row = dict(
                host=host,
                path="/api/data",
                method="GET",
                scheme="https",
                status=200,
                ms=34,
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
