import subprocess, os, sys


def test_gateway(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_ext4"],
        env={
            **os.environ,
            "SUD_DB": str(tmp_path / "ext.db"),
            "SUDARSHANA_MODE": "test",
        },
        check=True,
        timeout=25,
    )


if __name__ == "__main__":
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from .db import engine, init, rows
    from .ext4 import install
    from sdk.sudarshana_sdk import validate
    import json

    init()
    app = FastAPI()

    def cfg(c, p):
        return json.loads(
            c.exec_driver_sql("select config from projects where id=?", (p,)).scalar()
        )

    install(app, cfg, lambda _: None)
    with engine.connect() as c:
        p = c.exec_driver_sql("select id from projects").scalar()
    with TestClient(app) as client:
        base = "/api/" + p + "/ext"

        def state():
            return client.get(base).json()

        def act(action, **kw):
            return client.post(base, json=dict(action=action, **kw))

        entry = state()["registry"][0]
        try:
            validate(dict(entry, permission="network"))
        except ValueError:
            pass
        else:
            raise AssertionError()
        item = dict(name=entry["name"], digest=entry["digest"])
        assert act("Run", **item).status_code == 403
        assert act("Install", **item).status_code == 403
        assert act("Install", approved=True, **item).is_success
        assert act("Run", **item).status_code == 403
        assert act("Enable", **item).is_success
        assert act("Run", **item).is_success
        assert act("Flow", choices=["Finding review"]).status_code == 403
        assert act("Flow", approved=True, choices=["Network"]).status_code == 422
        assert act("Flow", approved=True, choices=["Finding review"]).is_success
        token = act(
            "Issue",
            name="Assistant",
            approved=True,
            choices=[
                "project_summary",
                "read_http",
                "finding_evidence",
                "assessment_summary",
                "security_coverage",
            ],
        ).json()["token"]

        def rpc(name="project_summary", project=p, key=token, args=None):
            return client.post(
                "/mcp/" + project,
                headers={"Authorization": "Bearer " + key},
                json=dict(
                    jsonrpc="2.0",
                    id=1,
                    method="tools/call",
                    params=dict(name=name, arguments={} if args is None else args),
                ),
            )

        assert rpc(key="incorrect").status_code == 401
        assert rpc(project="other").status_code == 401
        assert "result" in rpc().json()
        assert "error" in rpc("findings").json()
        from .db import uid, now

        with engine.begin() as c:
            source = rows(
                c,
                "select * from traffic where p=? and scheme='https' and sid='' order by t desc,rowid desc limit 1",
                p,
            )[0]
            j, f, e = uid(), uid(), uid()
            sql = c.exec_driver_sql
            sql(
                "insert into assessments values(?,?,?,?,?,?,?)",
                (j, p, now(), "Completed", "{}", now(), ""),
            )
            for host in (source["host"], "outside.invalid"):
                record = dict(
                    host=host,
                    path=source["path"],
                    scheme="https",
                    checks=[dict(rule="H01", state="Observed", evidence="private")],
                )
                sql(
                    "insert into assessed_resources values(?,?,?,?,?)",
                    (uid(), p, now(), j, json.dumps(record)),
                )
            finding = dict(
                assessmentFinding=f,
                rule="H01",
                host=source["host"],
                path=source["path"],
                endpoint="https://" + source["host"],
                severity="Low",
                status="Needs Review",
                links=[e],
            )
            for i, kind, data in [
                (f, "finding", finding),
                (e, "evidence", dict(assessmentFinding=f, text="private")),
            ]:
                sql(
                    "insert into documents values(?,?,?,?,?,?)",
                    (i, p, now(), kind, "private", json.dumps(data)),
                )

        def output(name, **args):
            data = rpc(name, args=args).json()
            assert "private" not in str(data)
            return json.loads(data["result"]["content"][0]["text"])

        assert output("assessment_summary")["outcomes"] == {"Observed": 1}
        assert output("security_coverage")["byRule"] == {"H01": {"Observed": 1}}
        assert output("read_http", id=source["id"])["id"] == source["id"]
        assert output("finding_evidence", id=f)["evidence"] == e
        for args in [dict(id="bad"), dict(id=uid()), dict(id=source["id"], extra=True)]:
            assert "error" in rpc("read_http", args=args).json()
        assert token not in str(state())
        assert act("Revoke", name=state()["clients"][0]["id"]).is_success
        assert rpc().status_code == 401
