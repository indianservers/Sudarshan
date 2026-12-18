import os
import subprocess
import sys


def run(mode, db, code):
    return subprocess.run(
        [sys.executable, "-c", code],
        env={**os.environ, "SUD_DB": str(db), "SUDARSHANA_MODE": mode},
        capture_output=True,
        text=True,
        timeout=30,
    )


def test_temporary_default():
    result = run(
        "test", "", "from backend.db import default_db,init; init();print(default_db)"
    )
    assert result.returncode == 0, result.stderr
    assert "sudarshana-test-" in result.stdout and not os.path.exists(
        result.stdout.strip()
    )


def test_binding(tmp_path):
    code = "from backend.db import init; init()"
    db = tmp_path / "workspace.db"
    assert run("invalid", db, code).returncode
    assert run("demo", db, code).returncode == 0
    for mode in ("test", "production"):
        assert "Database mode mismatch" in run(mode, db, code).stderr
    import sqlite3

    with sqlite3.connect(db) as c:
        c.execute("drop table store_mode")
    c.close()
    assert "Unmarked database" in run("production", db, code).stderr


def test_production(tmp_path):
    result = run(
        "production",
        tmp_path / "prod.db",
        """
from backend.main import app, key, origin
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
with TestClient(app, base_url=origin, headers={"Authorization": "Bearer " + key}) as api:
    assert api.get("/api/bootstrap").json() == {"mode":"production"}
    assert api.get("/api/projects").json() == []
    scope = dict(host="127.0.0.1",port=8877,path="/",scheme="http",state="Approved")
    assert api.post("/api/projects",json={"name":"Real","rules":[scope]}).status_code == 422
    scope.update(reference="TEST",contact="QA",expires="2099-12-31")
    p = api.post("/api/projects",json={"name":"Real","rules":[scope]}).json()
    base = "/api/" + p
    rule = api.get(base+"/assess").json()["rules"][0]["id"]
    for route, payload in [
        ("/action", dict(action="Start")),
        ("/lab/products", {}),
        ("/sites/start", {}),
        ("/replay", {}),
        ("/jobs", dict(kind="Workflow",steps=[dict(op="Validate")])),
        ("/assess/preview",dict(source="Lab",title="Lab",profile="Full",ruleIds=[rule])),
    ]:
        response = api.post(base+route,json=payload)
        assert response.status_code == 403,(route,response.text)
    try:
        with api.websocket_connect("/studio/"+p,headers={"origin":origin}):
            raise AssertionError("Echo reachable")
    except WebSocketDisconnect:
        pass
    assert api.get(base+"/assess").json()["findings"] == []
""",
    )
    assert result.returncode == 0, result.stderr
