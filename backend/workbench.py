import asyncio, json, time, re
from .db import MODE, require_lab
from .db import engine, uid, rows, audit, now, insert
from .sites import Sites
from fastapi import HTTPException, WebSocket
from pydantic import BaseModel, Field, ConfigDict
from typing import Literal
import httpx


def install(app, project, allowed, changed, key, origin, lab):
    def check(p, path, scheme="http", port=8877):
        with engine.connect() as c:
            cfg = project(c, p)
        if cfg.get("archived") or not allowed(cfg["rules"], path, scheme, port):
            log(p, "Scope", "Denied")
            raise HTTPException(403)

    def log(p, module, state="Completed", ms=0, corr=""):
        with engine.begin() as c:
            c.exec_driver_sql(
                "insert into operations values(?,?,?,?,?,?,?)",
                (uid(), p, now(), module, state, ms, corr or uid()),
            )
            audit(c, p, module + " · " + state)
        changed(p)

    tls = Sites(check, changed)
    app.state.sites = tls

    @app.get("/api/{p}/sites")
    def info(p: str):
        with engine.connect() as c:
            project(c, p)
        return tls.info(p)

    @app.post("/api/{p}/fixture-walk")
    async def walk(p: str):
        require_lab()
        return await tls.walk(p)

    @app.post("/api/{p}/sites/{mode}")
    async def sites(p: str, mode: Literal["start", "stop"]):
        require_lab()
        if mode == "start":
            await tls.start(p)
        elif tls.owner == p:
            await tls.stop()
        else:
            raise HTTPException(403)
        log(p, "HTTPS lab", mode)
        return tls.info(p)

    from .jobs import install as jobs
    from fastapi import Request
    from pydantic import ValidationError

    lock = asyncio.Lock()
    last = 0.0

    async def execute(p, request_dict, module="Request Studio", corr=""):
        nonlocal last
        try:
            r = Replay.model_validate(request_dict)
        except ValidationError:
            raise HTTPException(422)
        if r.path not in {"/" + n for n in lab.fixtures} | {
            "/validate",
            "/graphql",
            "/soap",
        }:
            raise HTTPException(403)
        if r.method not in ("GET", "HEAD", "OPTIONS") and not r.confirmed:
            raise HTTPException(403)
        if len(r.body.encode()) > 16384 or len(json.dumps(r.params)) > 4096:
            raise HTTPException(413)
        if any(
            k.lower() not in ["accept", "content-type", "accept-language", "x-test"]
            or not v.isascii()
            or not v.isprintable()
            or len(v) > 512
            for k, v in r.headers.items()
        ):
            raise HTTPException(422)
        async with lock:
            await asyncio.sleep(max(0, last + 0.25 - time.monotonic()))
            check(p, r.path)
            last = time.monotonic()
        start = time.monotonic()
        try:
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=lab.app),
                base_url="http://127.0.0.1:8877",
                trust_env=False,
                follow_redirects=False,
            ) as client:
                res = await asyncio.wait_for(
                    client.request(
                        r.method,
                        r.path,
                        content=r.body.encode(),
                        headers=r.headers,
                        params=r.params,
                    ),
                    r.timeout,
                )
        except asyncio.TimeoutError:
            log(p, module, "Timeout", 0, corr)
            raise HTTPException(408)
        check(p, r.path)
        if len(res.content) > 65536:
            raise HTTPException(413)
        ms = round(1000 * (time.monotonic() - start))
        headers = {
            k: v
            for k, v in res.headers.items()
            if k in ["content-type", "content-length", "location"]
        }
        if "location" in headers:
            check(p, headers["location"])
        item = insert(
            None,
            p,
            now(),
            "127.0.0.1:8877",
            r.path,
            r.method,
            res.status_code,
            ms,
            len(res.content),
            headers.get("content-type", "").split(";")[0],
            res.text,
        )
        result = dict(
            id=item[0],
            path=r.path,
            method=r.method,
            status=res.status_code,
            ms=ms,
            size=len(res.content),
            body=res.text,
            headers=headers,
            passed=res.status_code == r.expected
            and ms <= r.maxMs
            and r.contains in res.text,
            t=item[2],
        )
        with engine.begin() as c:
            c.exec_driver_sql(
                "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", item
            )
            if r.method == "POST":
                from .post_summary import numeric_id, save_summary
                save_summary(c, item[0], numeric_id(r.body, res.request.headers.get("content-type", "")))
            if module in ["Request Studio", "API Studio"]:
                c.exec_driver_sql(
                    "insert into results values(?,?,?,null,0,?)",
                    (item[0], p, now(), json.dumps(result)),
                )
        log(
            p, module, "Passed" if result["passed"] else "Mismatch", ms, corr or item[0]
        )
        return result

    stopjobs = jobs(app, project, execute, log, changed)

    @app.post("/api/{p}/replay")
    async def replay(
        p: str,
        req: Request,
        source: Literal["Request Studio", "API Studio"] = "Request Studio",
    ):
        require_lab()
        try:
            data = await req.json()
        except (ValueError, RecursionError):
            raise HTTPException(422)
        async with asyncio.timeout(15):
            task = asyncio.create_task(execute(p, data, source))
            try:
                while not task.done():
                    if await req.is_disconnected():
                        raise HTTPException(499)
                    await asyncio.sleep(0.025)
                return task.result()
            finally:
                if not task.done():
                    task.cancel()

    @app.get("/api/{p}/work")
    def work(p: str):
        with engine.connect() as c:
            project(c, p)
            docs = rows(
                c,
                "select * from documents where p=? and kind!='lab6' order by t desc,rowid desc limit 2000",
                p,
            )
            for x in docs:
                x["data"] = json.loads(x["data"])
            history = [
                json.loads(x["data"])
                for x in rows(
                    c,
                    "select data from results where p=? and job is null order by t desc,rowid desc limit 50",
                    p,
                )
            ]
            operations = rows(
                c, "select * from operations where p=? order by rowid desc limit 500", p
            )
            return dict(docs=docs, history=history, operations=operations)

    def editable(c, p, i):
        if (
            MODE == "production"
            and c.exec_driver_sql(
                "select 1 from documents d, json_each(d.data,'$.links') l where d.p=? and d.kind='finding' and l.value=? limit 1",
                (p, i),
            ).scalar()
        ):
            raise HTTPException(409, "Preserve evidence linked to a finding.")
        # Automatically generated records retain their original evidence.
        record = rows(
            c,
            "select data from documents where p=? and id=? and kind in ('finding','evidence')",
            p,
            i,
        )
        if record and json.loads(record[0]["data"]).get("assessmentFinding"):
            raise HTTPException(
                409, "Manage this record through the assessment review API."
            )

    @app.post("/api/{p}/documents")
    def save(p: str, doc: Document):
        data = json.dumps(doc.data, ensure_ascii=False)
        if len(data.encode()) > 50000:
            raise HTTPException(413)
        if sensitive(data + " " + doc.title):
            raise HTTPException(422)
        i = doc.id or uid()
        with engine.begin() as c:
            project(c, p)
            if MODE == "production" and doc.kind == "finding":
                if doc.data.get("status", "Observation") not in (
                    "Observation",
                    "Needs Review",
                    "Resolved",
                    "False Positive",
                    "Retest Required",
                ):
                    raise HTTPException(422, "Confirmation requires assessment review.")
                links = doc.data.get("links")
                rule = doc.data.get("rule")
                if (
                    not isinstance(rule, str)
                    or not rule.strip()
                    or not isinstance(links, list)
                    or not 1 <= len(links) <= 100
                ):
                    raise HTTPException(422)
                for link in links:
                    if (
                        not isinstance(link, str)
                        or not c.exec_driver_sql(
                            "select 1 from documents where p=? and id=? and kind='evidence'",
                            (p, link),
                        ).scalar()
                    ):
                        raise HTTPException(422)
            if "assessmentFinding" in doc.data:
                raise HTTPException(422)
            if doc.id:
                editable(c, p, doc.id)
                if not c.exec_driver_sql(
                    "update documents set t=?,title=?,data=? where p=? and id=? and kind=?",
                    (now(), doc.title, data, p, i, doc.kind),
                ).rowcount:
                    raise HTTPException(404)
            else:
                c.exec_driver_sql(
                    "insert into documents values(?,?,?,?,?,?)",
                    (i, p, now(), doc.kind, doc.title, data),
                )
        log(p, doc.kind, "Saved", 0, i)
        return i

    @app.delete("/api/{p}/documents/{i}")
    def remove(p: str, i: str):
        with engine.begin() as c:
            editable(c, p, i)
            if not c.exec_driver_sql(
                "delete from documents where p=? and id=?", (p, i)
            ).rowcount:
                raise HTTPException(404)
        log(p, "Workspace", "Deleted", 0, i)
        return True

    @app.post("/api/{p}/event/{name}")
    def event(
        p: str,
        name: Literal[
            "Decoder", "Diff", "Toolbox", "Token Analyzer", "Evidence export"
        ],
    ):
        with engine.connect() as c:
            project(c, p)
        log(p, name)
        return True

    @app.websocket("/studio/{p}")
    async def echo(ws: WebSocket, p: str):
        if MODE == "production":
            return await ws.close(code=1008)
        if ws.headers.get("origin") != origin or ws.headers.get("host") != origin.split("://", 1)[1]:
            return await ws.close()
        await ws.accept()
        try:
            if await asyncio.wait_for(ws.receive_text(), 5) != key:
                return await ws.close(code=1008)
            check(p, "/echo", "ws")
            sid = uid()
            log(p, "WebSocket", "Opened", 0, sid)
            await ws.send_json({"id": sid})
            for _ in range(100):
                msg = await asyncio.wait_for(ws.receive_text(), 120)
                check(p, "/echo", "ws")
                if len(msg.encode()) > 4096 or sensitive(msg):
                    return await ws.close(code=1008)
                await asyncio.sleep(0.25)
                check(p, "/echo", "ws")
                await ws.send_json({"message": msg})
                log(p, "WebSocket", "Echo", 0, sid)
            await ws.close()
        except (asyncio.TimeoutError, HTTPException):
            await ws.close(code=1008)
        except Exception:
            return

    async def shutdown():
        await stopjobs()
        await tls.stop()

    return shutdown


def sensitive(text):
    return bool(
        re.search(
            r'(?i)(?:bearer\s+\S+|-----BEGIN .*PRIVATE KEY|eyJ[\w-]+\.[\w-]+\.|(?:password|authorization|cookie|api[_-]?key|secret|access_token|refresh_token)\s*["\\]*\s*[:=]\s*["\\]*[\w+./-])',
            text,
        )
    )


class Replay(BaseModel):
    method: Literal["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"] = "GET"
    path: str
    body: str = ""
    headers: dict[str, str] = {}
    params: dict[str, str] = {}
    confirmed: bool = False
    timeout: float = Field(5, ge=0.1, le=10)
    expected: int = 200
    contains: str = ""
    maxMs: int = 10000


class Document(BaseModel):
    id: str | None = None
    kind: Literal[
        "request",
        "session",
        "definition",
        "comparison",
        "preset",
        "plan",
        "workflow",
        "evidence",
        "finding",
    ]
    title: str = Field(min_length=1, max_length=180)
    data: dict
