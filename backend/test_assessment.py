"""Run Chakra through the same authenticated API as the desktop, with disposable state."""

import os, sys, subprocess, time


def test_assessment(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_assessment"],
        env={
            **os.environ,
            "SUDARSHANA_MODE": "test",
            "SUD_DB": str(tmp_path / "chakra.db"),
        },
        check=True,
        timeout=40,
    )


if __name__ == "__main__":
    from fastapi.testclient import TestClient
    from .main import app, key, origin
    from .chakra import RULES

    with TestClient(
        app, base_url=origin, headers={"Authorization": "Bearer " + key}
    ) as api:
        rule = dict(
            host="127.0.0.1", port=8877, path="/", scheme="http", state="Approved"
        )
        plan = dict(
            source="Lab",
            profile="Fixture review",
            title="Chakra checks",
            ruleIds=[x["id"] for x in RULES],
        )

        def create(*rules):
            response = api.post(
                "/api/projects", json=dict(name="Integration", rules=rules)
            )
            assert response.is_success
            return "/api/" + response.json()

        def state(p):
            response = api.get(p + "/assess")
            assert response.is_success
            return response.json()

        def preview(p, payload=plan):
            return api.post(p + "/assess/preview", json=payload)

        def start(p, token, approved=True, payload=plan):
            return api.post(
                p + "/assess/start",
                json=dict(plan=payload, approval=dict(token=token, approved=approved)),
            )

        def run(p):
            result = start(p, preview(p).json()["token"])
            assert result.is_success, result.text
            return result.json()

        def wait(p, j, expected):
            deadline = time.monotonic() + 8
            while time.monotonic() < deadline:
                obj = next(x for x in state(p)["assessments"] if x["id"] == j)
                if obj["state"] == expected:
                    return obj
                assert obj["state"] not in ("Failed", "Completed", "Cancelled"), obj[
                    "state"
                ]
                time.sleep(0.08)
            raise AssertionError("Timed out waiting for " + expected)

        a, b = create(rule), create(rule)
        denied = create()
        assert preview(denied).status_code == 403
        assert preview(create(dict(rule, expires="2000-01-01"))).status_code == 403
        assert preview(create(dict(rule, state="Pending"))).status_code == 403
        assert preview(create(rule, dict(rule, state="Excluded"))).status_code == 403
        assert preview(a, dict(plan, limit=101)).status_code == 422
        assert preview(a, dict(plan, ruleIds=["unknown"])).status_code == 422
        assert preview(a, dict(plan, host="outside.invalid")).status_code == 422
        limited = create(dict(rule, exclude="/api"))
        assert not any(
            x["path"].startswith("/api") for x in preview(limited).json()["targets"]
        )
        pre = preview(a).json()
        assert (
            pre["total"] == 10
            and len(pre["rules"]) == 24
            and "fictional" not in str(pre)
        )
        assert not state(a)["assessments"]
        assert start(a, pre["token"], False).status_code == 403
        assert start(b, pre["token"]).status_code == 409
        assert (
            start(a, pre["token"], payload=dict(plan, title="Edited")).status_code
            == 409
        )
        assert start(a, "unapproved").status_code == 409

        j = run(a)
        assert api.post(b + "/assess/" + j + "/cancel").status_code == 404
        assert api.post(a + "/assess/" + j + "/pause").is_success
        count = len(wait(a, j, "Paused")["resources"])
        time.sleep(0.3)
        assert len(wait(a, j, "Paused")["resources"]) == count
        assert start(a, pre["token"]).status_code == 429
        assert api.post(a + "/assess/" + j + "/resume").is_success
        assert api.post(a + "/assess/" + j + "/cancel").is_success
        wait(a, j, "Cancelled")
        j = run(limited)
        assert api.post(
            "/api/projects?p=" + limited.split("/")[-1],
            json=dict(name="Revoked", rules=[]),
        ).is_success
        wait(limited, j, "Cancelled")

        job = wait(a, run(a), "Completed")
        assert len(job["resources"]) == 10
        assert (
            sum(
                check["state"] == "Observed"
                for r in job["resources"]
                for check in r["checks"]
            )
            == 20
        )
        assert len(state(a)["findings"]) == 20
        assert not state(b)["assessments"] and not state(b)["findings"]

        def findings():
            return {
                x["id"]: x["data"]
                for x in api.get(a + "/work").json()["docs"]
                if x["kind"] == "finding"
            }

        saved = findings()
        assert len(saved) == 20 and all(
            x["status"] == "Needs Review" and x["links"] for x in saved.values()
        )
        i = next(iter(saved))
        for protected in [i, saved[i]["links"][0]]:
            assert api.delete(a + "/documents/" + protected).status_code == 409
        assert (
            api.post(
                a + "/documents",
                json=dict(id=i, title="Replace", kind="finding", data={}),
            ).status_code
            == 409
        )

        def review(p, status):
            f = saved[i]
            return api.post(
                p + "/review/" + i,
                json=dict(
                    status=status,
                    severity=f["severity"],
                    confidence=f["confidence"],
                    links=f["links"],
                    reviewer="QA",
                    notes="Fixture reviewed",
                    reason="Verified synthetic result",
                ),
            )

        assert review(b, "Confirmed").status_code in (403, 404)
        assert review(a, "Confirmed").is_success
        assert findings()[i]["status"] == "Confirmed"
        assert review(a, "Resolved").is_success
        assert findings()[i]["status"] == "Resolved"
        wait(a, run(a), "Completed")
        current = findings()
        assert saved.keys() == current.keys()
        assert current[i]["status"] == "Retest Required"
        assert (
            current[i]["count"] == saved[i]["count"] + 1
            and current[i]["first"] == saved[i]["first"]
        )
        assert current[i]["links"] == saved[i]["links"]
        assert "fictional" not in str(state(a))
        custom = dict(
            name="Sniffing",
            description="Check header",
            header="X-Content-Type-Options",
            expected="nosniff",
            severity="Low",
            remediation="Enable nosniff",
        )
        response = api.post(a + "/assess/rules", json=custom)
        assert response.is_success
        matches = {x["path"]: x["checks"][0]["state"] for x in response.json()}
        assert matches["/account"] == "Observed" and matches["/catalog"] == "Passed"
        assert (
            api.post(
                a + "/assess/rules", json=dict(custom, header="Cookie")
            ).status_code
            == 422
        )
        assert (
            api.post(
                a + "/assess/rules", json=dict(custom, script="ignored")
            ).status_code
            == 422
        )
        transaction = api.post(a + "/replay", json={"path": "/products"}).json()["id"]
        passive = dict(plan, source="Traffic", transaction=transaction, ruleIds=["H03"])
        assert preview(b, passive).status_code == 403
        assert api.get(b + "/assess/transaction/" + transaction).status_code == 404
        before = api.get(a + "/data").json()["total"]
        token = preview(a, passive).json()["token"]
        response = start(a, token, payload=passive)
        job = wait(a, response.json(), "Completed")
        assert (
            len(job["resources"]) == 1
            and job["resources"][0]["checks"][0]["state"] == "Partial"
        )
        assert api.get(a + "/data").json()["total"] == before
        j = run(a)
        assert api.post("/api/emergency/stop").is_success
        wait(a, j, "Cancelled")
