import subprocess, sys, os


def test_lab_review(tmp_path):
    for mode in ["test", "production"]:
        subprocess.run(
            [sys.executable, "-m", "backend.test_lab6"],
            env=dict(
                os.environ, SUD_DB=str(tmp_path / (mode + ".db")), SUDARSHANA_MODE=mode
            ),
            check=True,
            timeout=30,
        )


if __name__ == "__main__":
    from .main import project, lab
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from .db import engine, rows, uid, now, MODE
    from .lab6 import install
    import json

    p = uid()
    scope = dict(host="127.0.0.1", port=8877, scheme="http", path="/", state="Approved")
    with engine.begin() as c:
        c.exec_driver_sql(
            "insert into projects values(?,?,?,?,?,0)",
            (p, "Review", json.dumps(dict(rules=[scope])), now(), now()),
        )
    app = FastAPI()
    app.state.lab_running = set()
    install(app, project, lambda p: None)
    with TestClient(app) as api:
        base = "/api/" + p + "/lab6"

        def run(**kwargs):
            return api.post(base, json=dict(approved=True, **kwargs))

        assert run().status_code == 403
        app.state.lab_running.add(p)
        if MODE == "production":
            assert api.get(base).status_code == 403 and run().status_code == 403
            sys.exit(0)
        assert run(url="custom").status_code == 422
        assert api.post(base, json={"approved": False}).status_code == 403
        assert api.get(base).json() is None
        result = run().json()
        assert result == api.get(base).json()
        assert result["passed"] == 9 and result["total"] == 10
        assert run().status_code == 429
        with engine.begin() as c:
            assert len(rows(c, "select id from traffic where p=?", p)) == 5
            scope["exclude"] = "/cookies"
            c.exec_driver_sql(
                "update projects set config=? where id=?",
                (json.dumps(dict(rules=[scope])), p),
            )
        assert run().status_code == 403 and api.get(base).json() is None
