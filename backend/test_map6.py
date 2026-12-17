"""No service process, network or workspace database required."""

from sqlalchemy import create_engine
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from . import map6


def test_archive_map(monkeypatch):
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    monkeypatch.setattr(map6, "engine", engine)
    cfg = dict(
        rules=[
            dict(
                host="unit.test",
                port=443,
                scheme="https",
                path="/",
                exclude="/private",
                state="Approved",
            )
        ]
    )
    with engine.begin() as c:
        c.exec_driver_sql(
            "create table traffic(id,p,t,scheme,host,path,method,status,mime,body,size)"
        )
        for i, p, path, body in [
            ("old", "p", "/", ""),
            (
                "first",
                "p",
                "/",
                '<a href="/next#top">OK</a><img src="/private"><a href="/foreign"><a href="/unknown"><a href="/secret?key=value">',
            ),
            ("second", "p", "/next", '<a href="/">Cycle</a><img src="last">'),
            ("third", "p", "/last", ""),
            ("hidden", "p", "/private", ""),
            ("foreign", "other", "/foreign", ""),
        ]:
            c.exec_driver_sql(
                "insert into traffic values(?,?,1,'https','unit.test',?,'GET',200,'text/html',?,0)",
                (i, p, path, body),
            )
    app = FastAPI()
    map6.install(app, lambda c, p: cfg, None)
    with TestClient(app) as client:
        url = "/api/p/map6?start=first"
        x = client.get(url).json()
        assert x["visited"] == 3 and len(x["edges"]) == 3
        assert {n["id"]: n["depth"] for n in x["nodes"]} == {
            "first": 0,
            "second": 1,
            "third": 2,
        }
        assert client.get(url + "&depth=1").json()["visited"] == 2
        assert client.get(url + "&depth=-1").status_code == 422
        assert client.get("/api/p/map6?start=foreign").status_code == 404
        with engine.begin() as c:
            c.exec_driver_sql(
                "insert into traffic values('fresh','p',2,'https','unit.test','/','GET',304,'text/html','',10)"
            )
            c.exec_driver_sql(
                "insert into traffic values('new','p',2,'https','unit.test','/new','GET',200,'text/html','',1)"
            )
        compare = "/api/p/map6/compare?split=2"
        delta = client.get(compare).json()
        assert delta["earlier"] == 3 and delta["later"] == 2
        assert delta["changes"][0]["fields"] == ["status", "size"]
        assert {x["kind"] for x in delta["changes"]} == {
            "Earlier only",
            "Later only",
            "Changed",
        }
        assert client.get("/api/p/map6/compare?split=0").status_code == 422
        cfg["rules"][0]["expires"] = "2000-01-01"
        assert client.get("/api/p/map6").json()["nodes"] == []
        assert client.get(compare).json()["changes"] == []
    engine.dispose()
