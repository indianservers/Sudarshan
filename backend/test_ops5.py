import subprocess, os, sys


def test_operations(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_ops5"],
        env={
            **os.environ,
            "SUD_DB": str(tmp_path / "ops.db"),
            "SUDARSHANA_MODE": "test",
        },
        check=True,
        timeout=30,
    )


if __name__ == "__main__":
    import json, time
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from . import db, ops5, assessment

    db.init()
    with db.engine.connect() as c:
        p = c.exec_driver_sql("select id from projects limit 1").scalar()

    def project(c, p):
        return json.loads(
            c.exec_driver_sql(
                "select config from projects where id=?", (p,)
            ).scalar_one()
        )

    app = FastAPI()
    ops5.member = lambda: "operator"
    for module in (assessment, ops5):
        module.install(app, project, lambda p: None)
    base = "/api/" + p + "/ops5"
    with TestClient(app) as client:

        def state():
            return client.get(base).json()

        def do(action, id=""):
            assert client.post(base, json=dict(action=action, id=id)).is_success

        def schedule(**data):
            return client.post(base + "/schedule", json=data)

        when = db.now() + 300
        a = dict(profile="Headers", limit=2, due=when)
        assert schedule(**a).status_code == 403
        assert state()["services"]["Scheduler"]["state"] == "Not started"
        do("Register")
        assert state()["worker"]["state"] == "Online"
        do("Drain")
        assert schedule(**a).status_code == 403
        do("Resume worker")
        preview = schedule(**a).json()
        assert preview["targets"], preview
        a.update(token=preview["token"], approved=True)
        assert schedule(**{**a, "limit": 3}).status_code == 403
        id = schedule(**a).json()
        assert schedule(**a).status_code == 409
        do("Pause", id)
        do("Resume", id)
        do("Cancel", id)
        assert state()["schedules"][0]["state"] == "Cancelled"
        id = schedule(**a).json()
        ops5.now = lambda: when
        for _ in range(50):
            client.portal.call(app.state.ops_tick)
            s = next(x for x in state()["schedules"] if x["id"] == id)
            if s["state"] == "Completed":
                break
            time.sleep(0.05)
        assert s["state"] == "Completed", s
        do("Revoke")
        do("Test")
        e = state()["events"][0]
        assert not e["seen"]
        do("Read", e["id"])
        assert state()["events"][0]["seen"]
        assert len(client.get(base + "/academy").json()["lessons"][0]) == 4
        for i in [1, 0]:
            assert client.post(
                base + "/quiz", json=dict(lesson=0, choice=i)
            ).json() == (i == 0)
        assert state()["progress"][0]["completed"] == 1
        ops5.member = lambda: "another"
        assert client.get(base + "/academy").json()["passed"] == []
