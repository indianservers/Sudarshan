"""Run schema and service checks in a process with its own database."""

import os
from pathlib import Path
import subprocess
import sys


def test_workbench(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_workbench"],
        env={
            **os.environ,
            "SUDARSHANA_MODE": "test",
            "SUD_DB": str(tmp_path / "workbench.db"),
        },
        timeout=30,
        check=True,
    )


if __name__ == "__main__":
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import inspect
    from fastapi.testclient import TestClient
    from .main import app, key, origin, engine

    migrations = Config()
    migrations.set_main_option(
        "script_location", str(Path(__file__).parent / "migrations")
    )
    with engine.begin() as c:
        migrations.attributes["connection"] = c
        tables = {"documents", "results", "jobs", "operations"}
        projects = c.exec_driver_sql("select id from projects").all()
        assert projects and tables <= set(inspect(c).get_table_names())
        command.downgrade(migrations, "v2")
        assert tables.isdisjoint(inspect(c).get_table_names())
        command.upgrade(migrations, "head")
        assert tables <= set(inspect(c).get_table_names())
        assert projects == c.exec_driver_sql("select id from projects").all()

    with TestClient(
        app, base_url=origin, headers={"Authorization": "Bearer " + key}
    ) as api:

        def create(*rules):
            data = api.post("/api/projects", json={"name": "Fixtures", "rules": rules})
            assert data.is_success
            return "/api/" + data.json()

        rule = dict(
            host="127.0.0.1", scheme="http", path="/", port=8877, state="Approved"
        )
        a = create(rule, dict(rule, scheme="ws"))
        b = create()
        limited = create(dict(rule, path="/redirect"))
        secret = "fixturePrivateMarker"
        doc = dict(kind="evidence", title="Observation", data={"note": "First"})
        docs = a + "/documents"
        identifier = api.post(docs, json=doc).json()
        doc.update(id=identifier, data={"note": "Updated"})
        assert api.post(docs, json=doc).json() == identifier
        assert api.get(a + "/work").json()["docs"][0]["data"] == doc["data"]
        assert api.post(b + "/documents", json=doc).status_code == 404
        assert api.delete(b + "/documents/" + identifier).status_code == 404
        assert not api.get(b + "/work").json()["docs"]
        assert api.delete(docs + "/" + identifier).is_success
        assert not api.get(a + "/work").json()["docs"]
        for field in ("password", "authorization", "api_key", "cookie"):
            sensitive = dict(kind="evidence", title="Blocked", data={field: secret})
            assert api.post(docs, json=sensitive).status_code == 422

        def replay(project, path, **extra):
            return api.post(project + "/replay", json=dict(path=path, **extra))

        assert replay(b, "/products").status_code == 403
        assert replay(a, "/validate", method="POST").status_code == 403
        assert (
            replay(a, "/products", headers={"Authorization": secret}).status_code == 422
        )
        assert replay(limited, "/redirect").status_code == 403
        assert not api.get(limited + "/work").json()["history"]
        redirect = replay(a, "/redirect", expected=302).json()
        assert redirect["passed"] and redirect["headers"]["location"] == "/products"
        assert "set-cookie" not in replay(a, "/cookies").json()["headers"]
        assert replay(a, "/products", contains="Orbit").json()["passed"]
        assert not replay(a, "/products", expected=404).json()["passed"]
        assert not api.get(b + "/work").json()["history"]

        for body in ('{"userId":123,"id":"45"}', '{"valid":15}', 'invalid'):
            response = replay(a, "/validate", method="POST", confirmed=True, body=body,
                              headers={"Content-Type":"application/json"})
            assert response.is_success, response.text
        assert api.get(a + "/astra/post-count").json() == dict(total=3,checked=2,matches=1)
        assert api.get(b + "/astra/post-count").json() == dict(total=0,checked=0,matches=0)

        def connect(project):
            return api.websocket_connect(
                "/studio/" + project.split("/")[-1],
                headers={"origin": origin, "host": origin[7:]},
            )

        for project, token in [(a, "wrong-key"), (b, key)]:
            with connect(project) as ws:
                ws.send_text(token)
                assert ws.receive()["code"] == 1008
        with connect(a) as ws:
            ws.send_text(key)
            sid = ws.receive_json()["id"]
            ws.send_text("hello")
            assert ws.receive_json() == {"message": "hello"}
            ws.send_text("Bearer " + secret)
            assert ws.receive()["code"] == 1008
        work = api.get(a + "/work")
        assert {
            x["state"] for x in work.json()["operations"] if x["correlation"] == sid
        } >= {"Opened", "Echo"}
        assert secret not in work.text and secret not in api.get(a + "/data").text

        saved = replay(a, "/products").json()
        assert api.post(
            a + "/action", json={"action": "Delete", "id": saved["id"]}
        ).is_success
        assert saved["id"] not in {
            x["id"] for x in api.get(a + "/work").json()["history"]
        }
        expired = replay(a, "/products").json()
        with engine.begin() as c:
            c.exec_driver_sql("update traffic set t=0 where id=?", (expired["id"],))
        assert api.post(a + "/retention?days=7").is_success
        assert expired["id"] not in {
            x["id"] for x in api.get(a + "/work").json()["history"]
        }
