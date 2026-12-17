"""A disposable interpreter prevents test imports from touching desktop data."""

import os, subprocess, sys, time


def test_phase_two_jobs(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_jobs"],
        env={
            **os.environ,
            "SUDARSHANA_MODE": "test",
            "SUD_DB": str(tmp_path / "jobs.db"),
        },
        check=True,
        timeout=25,
    )


if __name__ == "__main__":
    from .main import app, origin, key
    from fastapi.testclient import TestClient

    with TestClient(
        app, base_url=origin, headers={"Authorization": "Bearer " + key}
    ) as api:

        def create(approved):
            rules = (
                [
                    dict(
                        host="127.0.0.1",
                        scheme="http",
                        path="/",
                        port=8877,
                        state="Approved",
                    )
                ]
                if approved
                else []
            )
            return (
                "/api/"
                + api.post(
                    "/api/projects", json=dict(name="Synthetic job", rules=rules)
                ).json()
                + "/jobs"
            )

        a, b = create(True), create(False)

        def wait_for(base, job, status):
            for i in range(50):
                row = next(r for r in api.get(base).json() if r["id"] == job)
                if row["state"] == status:
                    return row["results"]
                time.sleep(0.08)
            raise AssertionError(row)

        plan = dict(
            steps=[
                dict(op="Validate", value=1),
                dict(op="Validate", value=101, expected=422),
            ],
            kind="Astra",
            approved=True,
            rate=4,
        )
        assert api.post(a, json={**plan, "approved": False}).status_code == 403
        assert (
            api.post(a, json={**plan, "steps": plan["steps"] * 26}).status_code == 422
        )
        assert (
            api.post(
                a, json={**plan, "steps": [dict(op="Compare")], "kind": "Workflow"}
            ).status_code
            == 422
        )
        j = api.post(a, json=plan).json()
        k = api.post(b, json=plan).json()
        assert wait_for(b, k, "Failed") == []
        results = wait_for(a, j, "Completed")
        assert [x["status"] for x in results] == [200, 422] and all(
            x["passed"] for x in results
        )
        flow = dict(
            steps=[
                dict(op=x) for x in ["Approval", "Send", "Check JSON", "Save evidence"]
            ],
            kind="Workflow",
            approved=True,
        )
        j = api.post(a, json=flow).json()
        wait_for(a, j, "Paused")
        assert api.post(b + "/" + j + "/resume").status_code == 404
        assert api.post(a + "/" + j + "/resume").is_success
        assert wait_for(a, j, "Completed")[-1]["evidence"]
        j = api.post(a, json=flow).json()
        k = api.post(a, json=flow).json()
        assert api.post(a, json=flow).status_code == 429
        assert api.post("/api/emergency/stop").is_success
        assert wait_for(a, j, "Cancelled") == wait_for(a, k, "Cancelled") == []
