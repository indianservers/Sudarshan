import sys, secrets, os, webbrowser, threading, time, json
from datetime import date
from .scope6 import valid_grant
from pathlib import Path
from fastapi import FastAPI, HTTPException, Request, WebSocket, Query
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field, ConfigDict
from typing import Literal
import psutil, asyncio
from .db import MODE, require_lab
from .db import engine, init, rows, uid, now, audit, insert

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "test-lab"))
import lab

from . import identity5

init()
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
key = os.getenv("SUD_KEY") or secrets.token_urlsafe(32)
https = os.getenv("SUD_HTTPS") == "1"
port = (8767 if os.getenv("SUD_ISOLATED_FIREFOX") == "1" else 8766) if https else 8765
origin = f"{'https' if https else 'http'}://127.0.0.1:{port}"
versions = {}
running = set()


def changed(p):
    versions[p] = versions.get(p, 0) + 1


@app.middleware("http")
async def protect(req: Request, next):
    if (
        req.headers.get("host") != f"127.0.0.1:{port}"
        or req.headers.get("origin", origin) != origin
    ):
        return Response(status_code=403)
    identity5.reset()
    if req.scope["path"].startswith("/api"):
        if not secrets.compare_digest(
            req.headers.get("authorization", "").encode(), ("Bearer " + key).encode()
        ):
            status = identity5.authorize(req)
            if status:
                return Response(status_code=status)
    if req.url.path.startswith(("/api", "/mcp/")):
        if (
            not req.headers.get("content-length", "0").isdigit()
            or int(req.headers.get("content-length", "0")) > 65536
            or "transfer-encoding" in req.headers
        ):
            return Response(status_code=413)
    res = await next(req)
    res.headers["X-Request-ID"] = uid()
    res.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws://127.0.0.1:8765; frame-ancestors 'none'; object-src 'none'"
    )
    if https:
        res.headers["Content-Security-Policy"] = res.headers["Content-Security-Policy"].replace(
            "ws://127.0.0.1:8765", f"wss://127.0.0.1:{port}"
        )
    res.headers["Cache-Control"] = "no-store"
    return res


class Rule(BaseModel):
    model_config = ConfigDict(str_max_length=255)
    host: str = Field(pattern=r"^[a-zA-Z0-9.-]+$")
    port: int = Field(ge=1, le=65535)
    scheme: Literal["http", "https", "ws", "wss"]
    path: str = Field(pattern=r"^/[a-zA-Z0-9/_-]*$")
    exclude: str = Field("", pattern=r"^(/[a-zA-Z0-9/_-]*)?$")
    state: Literal["Approved", "Pending", "Excluded"]
    starts: date | None = None
    reference: str = ""
    contact: str = ""
    expires: date | None = None
    notes: str = ""


def allowed(rules, path, scheme, port=8877):
    if "%" in path or ".." in path or "//" in path or chr(92) in path:
        return False
    ok = False
    for r in map(Rule.model_validate, rules):
        if (
            r.host.lower().rstrip(".") != "127.0.0.1"
            or r.port != port
            or r.scheme != scheme
            or not (path == r.path or path.startswith(r.path.rstrip("/") + "/"))
        ):
            continue
        if r.state == "Excluded" or r.exclude and path.startswith(r.exclude):
            return False
        if valid_grant(r.model_dump(), MODE == "production"):
            ok = True
    return ok


class Project(BaseModel):
    model_config = ConfigDict(str_max_length=2000, str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=80)
    organization: str = ""
    environment: str = "Local"
    description: str = ""
    purpose: str = ""
    notes: str = ""
    tags: str = ""
    archived: bool = False
    rules: list[Rule] = Field(default_factory=list, max_length=80)


def project(c, p):
    a = rows(c, "select * from projects where id=?", p)
    if not a:
        raise HTTPException(404)
    return json.loads(a[0]["config"])


@app.get("/api/bootstrap")
def bootstrap():
    return {"mode": MODE}


@app.get("/api/projects")
def projects():
    with engine.connect() as c:
        return [
            {**x, **json.loads(x.pop("config"))}
            for x in rows(c, "select * from projects order by updated desc")
        ]


@app.post("/api/projects")
def save(data: Project, p: str = ""):
    for rule in data.rules:
        if rule.starts and rule.expires and rule.starts > rule.expires:
            raise HTTPException(422, "Start date must not follow expiry")
        if (
            MODE == "production"
            and rule.state == "Approved"
            and (
                not rule.reference.strip()
                or not rule.contact.strip()
                or not rule.expires
            )
        ):
            raise HTTPException(422, "Approval requires reference, contact and expiry")
    cfg = data.model_dump_json(exclude={"name"})
    with engine.begin() as c:
        if p:
            project(c, p)
            c.exec_driver_sql(
                "update projects set name=?,config=?,updated=? where id=?",
                (data.name, cfg, now(), p),
            )
            running.discard(p)
            msg = "Project and scope updated"
        else:
            p = uid()
            c.exec_driver_sql(
                "insert into projects values(?,?,?,?,?,0)",
                (p, data.name, cfg, now(), now()),
            )
            msg = "Project created"
        audit(c, p, msg)
    changed(p)
    return p


@app.delete("/api/{p}")
async def delete(p: str):
    with engine.begin() as c:
        project(c, p)
        if c.exec_driver_sql("select count(*) from projects").scalar() < 2:
            raise HTTPException(409)
        if c.exec_driver_sql(
            "select count(*) from jobs where p=? and state in ('Pending','Running','Paused')",
            (p,),
        ).scalar():
            raise HTTPException(409, "Stop active jobs before deleting this project.")
        if c.exec_driver_sql(
            "select count(*) from assessments where p=? and finished is null", (p,)
        ).scalar():
            raise HTTPException(409)
        c.exec_driver_sql("delete from projects where id=?", (p,))
        audit(c, p, "Project deleted")
    running.discard(p)
    if app.state.sites.owner == p:
        await app.state.sites.stop()
    changed(p)
    return True


@app.get("/api/{p}/data")
def data(
    p: str,
    q: str = "",
    host: str = "",
    method: str = "",
    status: str = "",
    hours: int = Query(24, ge=1, le=87600),
    star: bool = False,
    page: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    ws: bool = False,
    path: str = "",
    order: Literal["newest", "oldest", "slowest", "largest", "status"] = "newest",
    minimum: int = 0,
    mime: str = "",
):
    with engine.connect() as c:
        project(c, p)
        retention = (
            c.exec_driver_sql("select days from retention where p=?", (p,)).scalar()
            or 0
        )
        start = now() - hours * 3600
        where = " from traffic where p=? and t>=? and ms>=?"
        args = [p, start, minimum]
        for k, v in [
            ("host", host),
            ("method", method),
            ("path", path),
            ("mime", mime),
        ]:
            if v:
                where += " and " + k + "=?"
                args.append(v)
        if status == "[45]":
            where += " and status>=400"
        elif status:
            where += " and cast(status as text) like ?"
            args.append(status + "%")
        if star:
            where += " and star=1"
        if q:
            where += " and instr(lower(host||path||method||note||body),lower(?))>0"
            args.append(q)

        def get(fields, end="", kind=" and sid=''"):
            return rows(c, "select " + fields + where + kind + " " + end, *args)

        def dist(k):
            return get(k + " name,count(*) value", "group by 1 order by 2 desc")

        ordering = {
            "newest": "t desc",
            "oldest": "t asc",
            "slowest": "ms desc",
            "largest": "size desc",
            "status": "status desc",
        }[order]
        items = get(
            "*",
            f"order by {ordering},rowid desc limit {limit} offset {page*limit}",
            " and sid!=''" if ws else " and sid=''",
        )
        if items:
            ids = [i["id"] for i in items]
            sources = {
                m["id"]: json.loads(m["data"])
                for m in rows(
                    c,
                    "select id,data from observation_metadata where id in ("
                    + ",".join("?" for _ in ids)
                    + ")",
                    *ids,
                )
            }
            for item in items:
                meta = sources.get(item["id"], {})
                item["source"] = (
                    item["direction"] if item["direction"] in ("Browser AJAX","Browser POST") else
                    "Browser navigation" if item["direction"] == "Browser" else
                    "Imported HAR"
                    if meta.get("source") == "Operator-imported HAR"
                    else "Unverified" if MODE == "production" else "Lab / synthetic"
                )
                for field in ("requestHeaders", "responseHeaders", "protocol", "xssControls"):
                    if field in meta:
                        item[field] = meta[field]
        html_history = get(
            "scheme,host,path,t,direction,case when direction='Browser' then "
            "(select json_extract(data,'$.xssControls') from policy_reviews r "
            "where r.id='browser-'||traffic.id and r.p=traffic.p) else "
            "(select json_extract(data,'$.xssControls') from observation_metadata m "
            "where m.id=traffic.id) end controls",
            "order by t desc,rowid desc limit 1001",
            " and sid='' and direction not in ('Browser AJAX','Browser POST')"
            " and mime in ('text/html','application/xhtml+xml')"
            " and method!='HEAD' and status>=200 and status not in (204,205)"
            " and status not between 300 and 399",
        ) if not ws else []
        return dict(
            xssHistory=[dict(row, controls=json.loads(row["controls"]) if row["controls"] else None)
                        for row in html_history[:1000]],
            xssLimited=len(html_history) > 1000,
            retention=retention,
            items=items,
            total=get("count(*) n")[0]["n"],
            channels=get("count(distinct sid) n,count(*) messages", "", " and sid!=''")[
                0
            ],
            series=get(
                f"cast((t-{start})/{hours*75} as integer)"
                + " bucket,count(*) n,sum(status>=400) errors,count(distinct host||path) endpoints,round(avg(ms)) latency",
                "group by 1",
            ),
            methods=dist("method"),
            codes=dist("cast(status/100 as int)"),
            protocols=dist("scheme"),
            types=dist("mime"),
            latencies=dist("cast(ms/100 as int)*100"),
            endpoints=get(
                "scheme,host,path,group_concat(distinct method) methods,count(*) n,min(t) first,max(t) last,round(avg(ms)) latency,group_concat(distinct status) codes,group_concat(distinct mime) types",
                "group by scheme,host,path order by n desc",
            ),
            hosts=rows(c, "select distinct host from traffic where p=?", p),
            logs=rows(
                c, "select * from audit where p=? order by rowid desc limit 500", p
            ),
            running=p in running,
            memory=psutil.Process().memory_info().rss // 1048576,
        )


class Action(BaseModel):
    action: Literal["Bookmark", "Delete", "Note", "Start", "Stop", "Export", "Settings"]
    id: str = ""
    note: str = Field("", max_length=500)


@app.post("/api/{p}/action")
def action(p: str, a: Action):
    if a.action in ("Start", "Stop"):
        require_lab()
    with engine.begin() as c:
        cfg = project(c, p)
        if a.action == "Start":
            if (
                cfg.get("archived")
                or not any(allowed(cfg["rules"], "/" + x, "http") for x in lab.fixtures)
                and not allowed(cfg["rules"], "/echo", "ws")
            ):
                raise HTTPException(403)
            running.add(p)
        if a.action == "Stop":
            running.discard(p)
        if a.action in ["Bookmark", "Delete", "Note"]:
            sql = {
                "Bookmark": "update traffic set star=1-star",
                "Delete": "delete from traffic",
                "Note": "update traffic set note=?",
            }[a.action]
            if not c.exec_driver_sql(
                sql + " where p=? and id=?",
                ((a.note,) if a.action == "Note" else ()) + (p, a.id),
            ).rowcount:
                raise HTTPException(404)
        audit(
            c,
            p,
            a.action
            + " · "
            + ("Lab observation" if a.action in ["Start", "Stop"] else "Workspace"),
        )
    changed(p)
    return True


@app.post("/api/{p}/lab/{name}")
def observe(p: str, name: str):
    require_lab()
    path = "/" + name
    scheme = "ws" if name == "echo" else "http"
    if name not in lab.fixtures and name != "echo":
        raise HTTPException(404)

    def check(c):
        if p not in running or not allowed(project(c, p)["rules"], path, scheme):
            raise HTTPException(403)

    with engine.connect() as c:
        check(c)
    start = time.perf_counter()
    sid = ""
    directions = [""]
    with TestClient(lab.app) as client:
        if name == "echo":
            sid = uid()
            directions = ["Sent", "Received"]
            with client.websocket_connect(path) as sock:
                sock.send_text('{"event":"hello"}')
                body = sock.receive_text()
            status = 101
            mime = "application/json"
        else:
            res = client.get(path, follow_redirects=False)
            body = res.text
            status = res.status_code
            mime = res.headers["content-type"].split(";")[0]
    ms = round((time.perf_counter() - start) * 1000)
    with engine.begin() as c:
        check(c)
        for direction in directions:
            c.exec_driver_sql(
                "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                insert(
                    c,
                    p,
                    now(),
                    "127.0.0.1:8877",
                    path,
                    "WS" if sid else "GET",
                    status,
                    ms,
                    len(body),
                    mime,
                    body,
                    sid,
                    direction,
                    scheme,
                ),
            )
        audit(c, p, "Observed lab " + path)
    changed(p)
    return True


@app.post("/api/{p}/retention")
def retention(p: str, days: int = Query(ge=0, le=3650)):
    with engine.begin() as c:
        project(c, p)
        c.exec_driver_sql("insert or replace into retention values(?,?)", (p, days))
        audit(c, p, "Retention updated")
    prune()
    changed(p)
    return True


def prune():
    with engine.begin() as c:
        for r in rows(c, "select * from retention where days>0"):
            if c.exec_driver_sql(
                "delete from traffic where p=? and t<?",
                (r["p"], now() - r["days"] * 86400),
            ).rowcount:
                audit(c, r["p"], "Expired records deleted")
                changed(r["p"])


from .health6 import Periodic

app.state.retention = Periodic("Retention", 3600, lambda: asyncio.to_thread(prune))


from contextlib import asynccontextmanager


@asynccontextmanager
async def lifecycle(app):
    task = asyncio.create_task(app.state.retention.run())
    worker = asyncio.create_task(app.state.ops_loop())
    try:
        yield
    finally:
        task.cancel()
        worker.cancel()
        await asyncio.gather(worker, task, return_exceptions=True)
        await workbench()
        engine.dispose()


app.router.lifespan_context = lifecycle


@app.websocket("/events/{p}")
async def events(ws: WebSocket, p: str):
    if ws.headers.get("origin") != origin or ws.headers.get("host") != origin.split("://", 1)[1]:
        return await ws.close()
    await ws.accept()
    try:
        if await asyncio.wait_for(ws.receive_text(), 5) != key:
            return
        last = -1
        while True:
            v = versions.get(p, 0)
            await ws.send_json(
                dict(type="refresh" if last != v else "heartbeat", project=p, version=v)
            )
            last = v
            await asyncio.sleep(1)
    except Exception:
        return


from .workbench import install

workbench = install(app, project, allowed, changed, key, origin, lab)
from .assessment import install as install_assessment

install_assessment(app, project, changed)
from . import intake, cert6

intake.install(app, project, changed)
cert6.install(app, project)
from . import astra, analytics4, providers4, ext4

from . import reports5, ops5, release5, map6, lab6, search8

app.state.lab_running = running

for module in (
    astra,
    analytics4,
    providers4,
    ext4,
    identity5,
    reports5,
    ops5,
    release5,
    map6,
    lab6,
    search8,
):
    module.install(app, project, changed)
from . import browser_session, daily
app.include_router(daily.router)
browser_session.install(app, project, changed, key)
app.mount("/", StaticFiles(directory="frontend/dist", html=True, check_dir=False))
if __name__ == "__main__":
    import uvicorn

    url = origin + "/#" + key
    import socket

    listener = socket.socket()
    listener.bind(("127.0.0.1", port))
    from .dashboard_tls import settings
    tls = settings() if https else {}
    if not os.getenv("SUD_KEY"):
        threading.Timer(1.5, webbrowser.open, args=[url]).start()
    uvicorn.Server(uvicorn.Config(app, access_log=False, **tls)).run(sockets=[listener])
