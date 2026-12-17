"""Local directory. The launcher is the trusted machine administrator."""

import hashlib, secrets, re, json, threading, time
from contextvars import ContextVar
from collections import Counter, deque
from datetime import date
from typing import Literal
from fastapi import HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.openapi.utils import get_openapi
from sqlalchemy.exc import IntegrityError
from pydantic import BaseModel, Field, ConfigDict
from .db import engine, rows, uid, now, audit, MODE
from .astra import allowed_finding, rules

ROOT = dict(id="root", role="System operator", org="", login="Operator")
principal = ContextVar("actor", default=ROOT)


def reset():
    principal.set(ROOT)


def actor():
    return principal.get()


roles = dict.fromkeys(
    ["Organization Owner", "Administrator", "Security Manager"],
    ["comment", "assign", "review"],
)
roles.update(
    {
        "Security Analyst": ["comment", "assign"],
        "Authorized Tester": ["comment"],
        "Developer": ["comment"],
        "Reviewer": ["comment", "review"],
        "Report Viewer": [],
        "Auditor": [],
        "Read-only User": [],
    }
)


def check(ok, status=403):
    if not ok:
        raise HTTPException(status)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def password(s, salt):
    return hashlib.scrypt(
        s.encode(), salt=salt.encode(), n=32768, r=8, p=2, maxmem=134217728
    ).hex()


lock = threading.Lock()
limits = {}


def throttle(k, n):
    with lock:
        t = time.monotonic()
        q = limits.setdefault(k, deque())
        while q and q[0] < t - 60:
            q.popleft()
        if len(q) >= n:
            return True
        q.append(t)
        return False


join = " from projects a left join project_spaces b on b.p=a.id left join workspaces w on w.id=b.workspace left join business_units u on u.id=w.unit left join organizations o on o.id=u.org"


def visible(c):
    a = actor()
    sql = (
        "select a.id,a.name,w.name workspace,w.id space,w.archived,u.name unit,o.name organization,o.id org,o.brand"
        + join
    )
    if a["id"] == "root":
        return rows(c, sql + " order by a.updated desc")
    if "scope" in a:
        return rows(c, sql + " where a.id=? and coalesce(w.archived,0)=0", a["scope"])
    return rows(c, sql + " where u.org=? and w.archived=0", a["org"])


def permit(c, p):
    check(any(x["id"] == p for x in visible(c)))


def authorize(req):
    path = req.scope["path"]
    method = req.method
    if path == "/api/v1/login" and method == "POST":
        return 429 if throttle("login", 15) else 0
    auth = req.headers.get("authorization", "")
    if not auth.startswith("Bearer "):
        return 401
    token = auth[7:]
    service = token.startswith("svc_")
    if not service and not token.startswith("member_"):
        return 401
    with engine.connect() as c:
        if service:
            found = rows(
                c,
                "select id,p scope,name login,'Service' role,'' org from service_keys where digest=? and expires>?",
                digest(token),
                now(),
            )
        else:
            found = rows(
                c,
                "select m.id,m.org,m.role,m.login,s.id sid from members m join local_sessions s on m.id=s.member where active=1 and s.digest=? and s.expires>?",
                digest(token),
                now(),
            )
        if not found:
            return 401
        principal.set(found[0])
        if throttle(actor()["id"], 120):
            return 429
        if method == "GET" and re.fullmatch(
            r"/api/v1/(projects(/[a-zA-Z0-9_-]+/findings)?|openapi\.json)", path
        ):
            return 0
        if service:
            return 403
        if method == "GET" and path in ("/api/bootstrap", "/api/v1/me"):
            return 0
        if method == "POST" and re.fullmatch(
            r"/api/v1/(logout|projects/[a-zA-Z0-9_-]+/cases)", path
        ):
            return 0
        match = re.fullmatch(r"/api/([a-zA-Z0-9_-]+)/ops5/(academy|quiz)", path)
        if (
            match
            and (method, match[2]) in [("GET", "academy"), ("POST", "quiz")]
            and any(x["id"] == match[1] for x in visible(c))
        ):
            return 0
    return 403


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=128)


class Login(Model):
    login: str = Field(pattern=r"^[a-zA-Z0-9_.@-]{3,80}$")
    password: str = Field(min_length=12, max_length=128)


class Member(Login):
    org: str
    role: str
    team: str


class Access(Model):
    id: str
    role: str
    active: bool


class Space(Model):
    org: str = Field(min_length=1)
    unit: str = Field(min_length=1)
    workspace: str = Field(min_length=1)
    brand: str = ""
    p: str


class Key(Model):
    p: str
    name: str = Field(min_length=1)
    days: int = Field(default=30, ge=1, le=90)
    replace: str = ""


class Case(Model):
    finding: str
    version: int = Field(ge=0)
    note: str = Field(min_length=1, max_length=1500)
    action: Literal["comment", "assign", "review"]
    owner: str = ""
    due: date | None = None
    state: Literal["Open", "In progress", "Review", "Risk accepted", "Closed"] = "Open"


def findings(c, p, cfg):
    for row in rows(
        c,
        "select d.id,d.t,d.data,b.data task,b.version from documents d left join case_tasks b on d.id=b.finding and d.p=b.p where d.p=? and d.kind='finding' order by d.t desc,d.id",
        p,
    ):
        d = json.loads(row["data"])
        rule = rules.get(d.get("rule"))
        if (
            not rule
            or not d.get("assessmentFinding")
            or d.get("mergedInto")
            or not d.get("links")
            or not allowed_finding(cfg, d)
            or MODE == "production"
            and d.get("synthetic")
        ):
            continue
        task = json.loads(row["task"] or "{}")
        if (
            task.get("state") == "Risk accepted"
            and task["due"] < date.today().isoformat()
        ):
            task["state"] = "Review"
        yield dict(
            id=row["id"],
            t=row["t"],
            title=rule["name"],
            rule=d["rule"],
            evidence=d["links"][0],
            severity=d["severity"],
            status=d["status"],
            synthetic=bool(d.get("synthetic")),
            task=task,
            version=row["version"] or 0,
        )


def record_access(c, org, action):
    for r in rows(
        c,
        "select b.p from project_spaces b join workspaces w on w.id=b.workspace join business_units u on u.id=w.unit where u.org=?",
        org,
    ):
        audit(c, r["p"], action)


def install(app, project, changed):
    @app.exception_handler(RequestValidationError)
    async def invalid(req, error):
        return JSONResponse({"detail": "Invalid request fields"}, 422)

    @app.exception_handler(IntegrityError)
    async def conflict(req, error):
        return JSONResponse({"detail": "Record conflict"}, 409)

    @app.post("/api/v1/login")
    def login(data: Login):
        with engine.begin() as c:
            found = rows(
                c,
                "select * from members where login=? and active=1",
                data.login.lower(),
            )
            salt, expected = (found[0]["password"] if found else "unknown:-").split(":")
            check(secrets.compare_digest(password(data.password, salt), expected), 401)
            token = "member_" + secrets.token_urlsafe(32)
            c.exec_driver_sql("delete from local_sessions where expires<=?", (now(),))
            c.exec_driver_sql(
                "insert into local_sessions values(?,?,?,?,?)",
                (uid(), now(), found[0]["id"], digest(token), now() + 28800),
            )
            record_access(c, found[0]["org"], "Session started " + found[0]["id"])
            return {"token": token}

    @app.post("/api/v1/logout")
    def logout():
        with engine.begin() as c:
            c.exec_driver_sql(
                "delete from local_sessions where id=?", (actor().get("sid"),)
            )
        return True

    @app.get("/api/v1/me")
    def me():
        return dict(
            user=actor(),
            permissions=roles.get(actor()["role"], ["comment", "assign", "review"]),
            mode=MODE,
        )

    @app.get("/api/v1/openapi.json")
    def schema():
        spec = get_openapi(
            title="Sudarshana local API",
            version="1.0.0-preview",
            routes=[r for r in app.routes if r.path.startswith("/api/v1/")],
        )
        spec["components"]["securitySchemes"] = {
            "bearer": {"type": "http", "scheme": "bearer"}
        }
        spec["security"] = [{"bearer": []}]
        spec["paths"]["/api/v1/login"]["post"]["security"] = []
        return spec

    @app.get("/api/v1/projects")
    def projects():
        with engine.connect() as c:
            out = visible(c)
            for x in out:
                f = list(findings(c, x["id"], project(c, x["id"])))
                x.update(
                    severity=Counter(i["severity"] for i in f),
                    total=len(f),
                    states=Counter(i["task"].get("state", "Open") for i in f),
                    days=Counter(
                        time.strftime("%Y-%m-%d", time.gmtime(i["t"])) for i in f
                    ),
                    traffic=rows(
                        c, "select count(*) n from traffic where p=?", x["id"]
                    )[0]["n"],
                )
            return out

    @app.get("/api/v1/projects/{p}/findings")
    def listing(
        p: str,
        offset: int = Query(0, ge=0),
        limit: int = Query(50, ge=1, le=100),
        q: str = Query("", max_length=100),
    ):
        with engine.connect() as c:
            permit(c, p)
            f = [
                x
                for x in findings(c, p, project(c, p))
                if q.lower()
                in (x["title"] + " " + x["severity"] + " " + x["rule"]).lower()
            ]
            page = f[offset : offset + limit]
            members = []
            if "scope" not in actor():
                members = rows(
                    c,
                    "select m.id,m.login from members m join business_units u on m.org=u.org join workspaces w on w.unit=u.id join project_spaces b on b.workspace=w.id where b.p=? and m.active=1",
                    p,
                )
                for i in page:
                    i["events"] = [
                        dict(t=r["t"], author=r["author"], **json.loads(r["data"]))
                        for r in rows(
                            c,
                            "select * from case_events where p=? and finding=? order by rowid desc limit 50",
                            p,
                            i["id"],
                        )
                    ]
            return dict(items=page, total=len(f), members=members)

    @app.post("/api/v1/projects/{p}/cases")
    def update(p: str, data: Case):
        check(data.action in me()["permissions"])
        with engine.begin() as c:
            c.exec_driver_sql("begin immediate")
            permit(c, p)
            item = next(
                (x for x in findings(c, p, project(c, p)) if x["id"] == data.finding),
                None,
            )
            check(item, 404)
            check(item["version"] == data.version, 409)
            task = item["task"]
            if data.action == "assign":
                check(
                    any(
                        m["id"] == data.owner
                        for m in rows(
                            c,
                            "select m.id from members m join business_units u on m.org=u.org join workspaces w on w.unit=u.id join project_spaces b on b.workspace=w.id where b.p=? and m.active=1",
                            p,
                        )
                    )
                )
                task.update(
                    owner=data.owner,
                    due=str(data.due) if data.due else "",
                    state="In progress",
                )
            if data.action == "review":
                if data.state == "Risk accepted":
                    check(data.due and data.due > date.today(), 422)
                    task["due"] = str(data.due)
                elif data.due:
                    task["due"] = str(data.due)
                task["state"] = data.state
            c.exec_driver_sql(
                "insert into case_tasks values(?,?,?,?,?,?) on conflict(finding) do update set version=excluded.version,data=excluded.data,t=excluded.t",
                (uid(), now(), p, data.finding, data.version + 1, json.dumps(task)),
            )
            c.exec_driver_sql(
                "insert into case_events values(?,?,?,?,?,?)",
                (
                    uid(),
                    now(),
                    p,
                    data.finding,
                    actor()["login"],
                    json.dumps(dict(note=data.note, action=data.action, **task)),
                ),
            )
            audit(c, p, f'{actor()["id"]} {data.action} {data.finding}')
        changed(p)
        return True

    @app.get("/api/v1/admin")
    def admin():
        with engine.connect() as c:
            return dict(
                roles=roles,
                orgs=rows(c, "select * from organizations"),
                members=rows(c, "select id,login,org,role,team,active from members"),
                keys=rows(c, "select id,p,name,expires from service_keys"),
            )

    @app.post("/api/v1/spaces")
    def space(data: Space):
        with engine.begin() as c:
            project(c, data.p)
            parent = None
            for table, name, col in [
                ("organizations", data.org, None),
                ("business_units", data.unit, "org"),
                ("workspaces", data.workspace, "unit"),
            ]:
                check(name.strip(), 422)
                cond = "name=?" + (f" and {col}=?" if col else "")
                args = (name, parent) if col else (name,)
                result = rows(c, f"select id from {table} where " + cond, *args)
                if result:
                    parent = result[0]["id"]
                else:
                    ident = uid()
                    c.exec_driver_sql(
                        f"insert into {table}(id,t,{col or 'brand'},name) values(?,?,?,?)",
                        (ident, now(), parent or data.brand, name),
                    )
                    parent = ident
            c.exec_driver_sql(
                "insert into project_spaces values(?,?,?,?)",
                (uid(), now(), parent, data.p),
            )
            audit(c, data.p, "Workspace linked " + parent)
        return True

    @app.post("/api/v1/archive/{space}")
    def archive(space: str, archived: bool):
        with engine.begin() as c:
            check(
                c.exec_driver_sql(
                    "update workspaces set archived=? where id=?", (archived, space)
                ).rowcount,
                404,
            )
            for r in rows(c, "select p from project_spaces where workspace=?", space):
                audit(c, r["p"], "Archived " + str(archived))
        return True

    @app.post("/api/v1/members")
    def member(data: Member):
        check(data.role in roles, 422)
        salt = secrets.token_hex(16)
        with engine.begin() as c:
            c.exec_driver_sql(
                "insert into members values(?,?,?,?,?,?,?,1)",
                (
                    uid(),
                    now(),
                    data.org,
                    data.login.lower(),
                    data.role,
                    salt + ":" + password(data.password, salt),
                    data.team,
                ),
            )
            record_access(
                c, data.org, "Member created " + data.login.lower() + " / " + data.role
            )
        return True

    @app.post("/api/v1/access")
    def access(data: Access):
        check(data.role in roles, 422)
        with engine.begin() as c:
            check(
                c.exec_driver_sql(
                    "update members set role=?,active=? where id=?",
                    (data.role, data.active, data.id),
                ).rowcount,
                404,
            )
            c.exec_driver_sql("delete from local_sessions where member=?", (data.id,))
            org = rows(c, "select org from members where id=?", data.id)[0]["org"]
            record_access(
                c, org, f"Access updated {data.id} / {data.role} / active={data.active}"
            )
        return True

    @app.post("/api/v1/keys")
    def issue(data: Key):
        token = "svc_" + secrets.token_urlsafe(32)
        with engine.begin() as c:
            project(c, data.p)
            if data.replace:
                check(
                    c.exec_driver_sql(
                        "delete from service_keys where id=? and p=?",
                        (data.replace, data.p),
                    ).rowcount,
                    404,
                )
            c.exec_driver_sql(
                "insert into service_keys values(?,?,?,?,?,?,?)",
                (
                    uid(),
                    now(),
                    data.p,
                    data.name,
                    digest(token),
                    now() + data.days * 86400,
                    "read",
                ),
            )
            audit(c, data.p, "Issued read key " + data.name)
        return {"token": token}

    @app.delete("/api/v1/keys/{ident}")
    def revoke(ident: str):
        with engine.begin() as c:
            record = rows(c, "select p from service_keys where id=?", ident)
            check(record, 404)
            c.exec_driver_sql("delete from service_keys where id=?", (ident,))
            audit(c, record[0]["p"], "Revoked read key")
        return True
