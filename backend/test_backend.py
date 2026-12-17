import os, tempfile, time
from pathlib import Path
from fastapi.testclient import TestClient

os.environ["SUDARSHANA_MODE"] = "test"
temp = tempfile.TemporaryDirectory()
os.environ["SUD_DB"] = str(Path(temp.name) / "test.db")
from .main import app, key, origin, allowed, engine, uid, insert, now

client = TestClient(app, base_url=origin, headers={"Authorization": "Bearer " + key})


def teardown_module():
    engine.dispose()
    temp.cleanup()


def create(name, rules=[]):
    return client.post("/api/projects", json=dict(name=name, rules=rules)).json()


def test_auth():
    assert TestClient(app, base_url=origin).get("/api/projects").status_code == 401
    assert (
        client.get(
            "/api/projects", headers={"Origin": "https://external.test"}
        ).status_code
        == 403
    )
    assert (
        client.post("/api/projects", json={"name": "", "rules": [{}]}).status_code
        == 422
    )


def rule(**kw):
    return dict(
        dict(host="127.0.0.1", port=8877, scheme="http", state="Approved", path="/"),
        **kw
    )


def test_scope():
    for path in ["/../outside", "/%2e", "//bad", "/secret"]:
        assert not allowed([rule(exclude="/secret")], path, "http")
    for r in [
        rule(state="Pending"),
        rule(host="127.0.0.1.test"),
        rule(expires="2020-01-01"),
        rule(port=8878),
        rule(scheme="ws"),
    ]:
        assert not allowed([r], "/products", "http")
    assert not allowed([rule(), rule(state="Excluded")], "/products", "http")


def test_isolation():
    a, b = create("one", [rule(), rule(scheme="ws")]), create("two")

    def action(p, action, id=""):
        return client.post("/api/" + p + "/action", json=dict(action=action, id=id))

    assert action(b, "Start").status_code == 403
    assert action(a, "Start").is_success
    for x in ["redirect", "echo", "cookies"]:
        assert client.post("/api/" + a + "/lab/" + x).is_success
    data = client.get("/api/" + a + "/data").json()
    assert (
        data["total"] == 2
        and data["channels"]["messages"] == 2
        and "fictional" not in str(data)
    )
    assert client.get("/api/" + b + "/data").json()["total"] == 0
    i = data["items"][0]["id"]
    assert action(b, "Delete", i).status_code == 404
    assert action(a, "Bookmark", i).is_success
    assert client.get("/api/" + a + "/data?star=true").json()["total"] == 1
    assert client.get("/api/" + a + "/data?q=redirect&status=3").json()["total"] == 1
    assert client.post("/api/projects?p=" + a, json={"name": "edited"}).is_success
    assert client.post("/api/" + a + "/lab/products").status_code == 403
    assert client.delete("/api/" + a).is_success
    assert client.get("/api/" + a + "/data").status_code == 404


def test_large():
    p = create("bulk")
    with engine.begin() as c:
        for j in range(100):
            c.exec_driver_sql(
                "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                [
                    insert(
                        c,
                        p,
                        now(),
                        "atlas.test",
                        "/products/" + str(i),
                        "GET",
                        200,
                        10,
                        2,
                        "application/json",
                        "{}",
                    )
                    for i in range(1000)
                ],
            )
    start = time.perf_counter()
    data = client.get("/api/" + p + "/data?page=999").json()
    print("100k combined query seconds", time.perf_counter() - start)
    assert data["total"] == 100000 and len(data["items"]) == 100
