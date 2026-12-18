"""Local only. One worker capability per project. Immutable approval, no egress."""

import asyncio, secrets, json, hmac
from typing import Literal
import psutil
from fastapi import HTTPException
from pydantic import Field
from .db import now, engine, rows, audit, uid
from .assessment import Plan, Approval, Input, digest, dump, require
from .chakra import RULES

LESSONS = [
    (
        "HTTP fundamentals",
        "A status describes the server response. A 404 does not establish a vulnerability.",
        "What does 404 describe?",
        ["Resource not found", "Invalid TLS", "Successful update"],
        0,
    ),
    (
        "HTTPS fundamentals",
        "Verify the service name and certificate chain. A trusted transport does not establish application safety.",
        "A browser reports an identity mismatch. What next?",
        ["Continue anyway", "Stop and verify deployment", "Disable checks"],
        1,
    ),
    (
        "HTTP headers",
        "The response Content-Type tells clients which representation was sent. Compare it with the contract.",
        "Which header describes response format?",
        ["Origin", "Vary", "Content-Type"],
        2,
    ),
    (
        "Cookies and sessions",
        "HttpOnly restricts script access to a cookie. Secure limits transmission to secure channels.",
        "Which flag restricts script access?",
        ["Secure", "HttpOnly", "Path"],
        1,
    ),
    (
        "API security",
        "Authorize access to each object on the server for the current principal.",
        "Where should access be enforced?",
        ["API service", "Button visibility", "Client storage"],
        0,
    ),
    (
        "Input validation",
        "Use a typed schema and reject unexpected fields at the service boundary.",
        "Choose a defensive review action.",
        ["Trust all text", "Rely only on HTML inputs", "Validate types and limits"],
        2,
    ),
    (
        "Security configuration",
        "Choose narrow permissions and explicit grants. Review defaults after deployment.",
        "Which default is safer?",
        ["Explicit grants", "Global write", "Shared credentials"],
        0,
    ),
    (
        "Secure coding",
        "Bind values with database parameters and use allowlists for identifiers.",
        "How should a query receive a value?",
        ["String concatenation", "Parameter binding", "Raw template"],
        1,
    ),
    (
        "Finding analysis",
        "A signal is a review prompt. Check scope and supporting records before confirmation.",
        "What supports confirmation?",
        ["Anomaly alone", "Severity alone", "Reviewed evidence"],
        2,
    ),
    (
        "CVSS fundamentals",
        "A CVSS score communicates technical severity. Business risk also depends on exposure and context.",
        "What additional factor matters for business priority?",
        ["Asset criticality", "Chart size", "Record order"],
        0,
    ),
    (
        "Evidence management",
        "Only retain necessary authorized data. Remove credentials and personal identifiers from shared evidence.",
        "How should shared logs be prepared?",
        ["Include tokens", "Redact sensitive data", "Publish everything"],
        1,
    ),
    (
        "Remediation verification",
        "Repeat the authorized check after deployment with comparable scope and fresh evidence.",
        "When is a fix verified?",
        [
            "After a ticket closes",
            "If assessment was cancelled",
            "After a reviewed retest",
        ],
        2,
    ),
]


class Schedule(Input):
    due: int = Field(gt=0)
    limit: int = Field(default=10, ge=1, le=50)
    profile: Literal["Headers", "Cookies", "All built-ins"]
    approved: bool = False
    token: str = ""


class Operation(Input):
    action: Literal[
        "Register",
        "Drain",
        "Resume worker",
        "Revoke",
        "Cancel",
        "Pause",
        "Resume",
        "Test",
        "Read",
    ]
    id: str = ""


class Attempt(Input):
    lesson: int = Field(ge=0, lt=len(LESSONS))
    choice: int = Field(ge=0, le=2)


def member():
    from .identity5 import actor

    return actor()["id"]


def plan(a):
    return Plan(
        title="Scheduled review",
        profile=a.profile,
        source="Traffic",
        limit=a.limit,
        ruleIds=[
            r["id"]
            for r in RULES
            if a.profile == "All built-ins" or r["category"] == a.profile
        ],
    )


def install(app, project, changed):
    base = "/api/{p}/ops5"
    keys = {}

    def worker(c, p):
        w = rows(c, "select * from ops_workers where p=?", p)
        return w[0] if w else None

    def valid(w):
        return (
            w
            and w["state"] == "Online"
            and w["id"] in keys
            and secrets.compare_digest(w["secret"], digest(keys[w["id"]]))
        )

    def setstate(c, s, state, reason="", job=""):
        c.exec_driver_sql(
            "update ops_schedule set state=?,reason=?,job=? where id=? and p=?",
            (state, reason, job or s["job"], s["id"], s["p"]),
        )
        audit(c, s["p"], "Scheduled review · " + state)

    def sign(w, a, approval):
        return hmac.digest(
            keys[w["id"]].encode(),
            dump([w["p"], w["id"], a.due, a.limit, a.profile, approval]).encode(),
            "sha256",
        ).hex()

    async def tick():
        with engine.begin() as c:
            t = now()
            for w in rows(
                c, "select * from ops_workers where state in ('Online','Draining')"
            ):
                if w["id"] in keys:
                    c.exec_driver_sql(
                        "update ops_workers set heartbeat=? where id=?", (t, w["id"])
                    )
                else:
                    audit(c, w["p"], "Worker disconnected · registration expired")
                    c.exec_driver_sql(
                        "update ops_workers set state='Offline' where id=?", (w["id"],)
                    )
                    c.exec_driver_sql(
                        "update ops_schedule set state='Expired',reason='Restart requires reapproval' where p=? and state in ('Pending','Paused','Running')",
                        (w["p"],),
                    )
            for s in rows(
                c,
                "select s.*,a.state as current from ops_schedule s left join assessments a on s.job=a.id and s.p=a.p where s.state='Running'",
            ):
                if s["current"] in ("Completed", "Failed", "Cancelled"):
                    setstate(c, s, s["current"])
            for s in rows(
                c, "select * from ops_schedule where state='Paused' and due<?", t - 60
            ):
                setstate(c, s, "Expired", "Paused through start window")
            due = rows(
                c,
                "select * from ops_schedule where state='Pending' and due<=? order by due limit 4",
                t,
            )
        for s in due:
            p = s["p"]
            try:
                a = Schedule(**json.loads(s["payload"]))
                with engine.connect() as c:
                    w = worker(c, p)
                require(valid(w) and 0 <= now() - a.due <= 60, 403)
                spec = plan(a)
                preview = app.state.ops_preview(p, spec)
                require(
                    secrets.compare_digest(sign(w, a, preview["token"]), a.token), 403
                )
                job = await app.state.ops_start(
                    p, spec, Approval(approved=True, token=preview["token"])
                )
            except (HTTPException, ValueError):
                with engine.begin() as c:
                    setstate(
                        c,
                        s,
                        "Expired",
                        "Worker, scope, records, capacity or start window unavailable",
                    )
            else:
                with engine.begin() as c:
                    setstate(c, s, "Running", job=job)
            changed(p)

    from .health6 import Periodic

    scheduler = Periodic("Scheduler", 3, tick)
    app.state.ops_loop = scheduler.run
    app.state.ops_tick = tick

    @app.get(base)
    def status(p: str):
        with engine.connect() as c:
            project(c, p)
            w = worker(c, p)
            if w:
                w.pop("secret")
            user = member()
            events = rows(
                c,
                "select a.id,a.t,a.msg,r.id is not null as seen from audit a left join ops_read r on r.p=a.p and r.event=a.id and r.member=? where a.p=? order by a.rowid desc limit 100",
                user,
                p,
            )
            schedules = rows(
                c,
                "select id,t,due,state,job,reason,json_extract(payload,'$.profile') profile,json_extract(payload,'$.limit') as cap from ops_schedule where p=? order by state='Pending' desc,due desc limit 150",
                p,
            )
            progress = rows(
                c,
                "select member,count(*) attempts,count(distinct case when passed then lesson end) completed,max(t) latest from ops_lessons where p=? group by member",
                p,
            )
            return dict(
                services={
                    "Scheduler": scheduler.report(),
                    **(
                        {"Retention": app.state.retention.report()}
                        if hasattr(app.state, "retention")
                        else {}
                    ),
                },
                worker=w,
                events=events,
                schedules=schedules,
                progress=progress,
                cpu=psutil.cpu_percent(),
                memory=round(psutil.Process().memory_info().rss / 1048576, 1),
            )

    @app.post(base + "/schedule")
    async def schedule(p: str, a: Schedule):
        require(now() < a.due <= now() + 86400 * 90)
        with engine.connect() as c:
            w = worker(c, p)
            require(valid(w), 403)
            require(
                not rows(
                    c,
                    "select id from ops_schedule where p=? and state in ('Paused','Pending','Running') and abs(due-?)<180",
                    p,
                    a.due,
                ),
                409,
            )
        preview = app.state.ops_preview(p, plan(a))
        ticket = sign(w, a, preview["token"])
        if not a.approved:
            return dict(token=ticket, targets=preview["targets"])
        require(secrets.compare_digest(ticket, a.token), 403)
        i = uid()
        with engine.begin() as c:
            c.exec_driver_sql(
                "insert into ops_schedule values(?,?,?,?,?,?,?,?,?)",
                (i, p, now(), member(), a.due, a.model_dump_json(), "Pending", "", ""),
            )
            audit(c, p, "Scheduled review approved")
        changed(p)
        return i

    @app.post(base)
    async def act(p: str, a: Operation):
        action = a.action
        with engine.begin() as c:
            project(c, p)
            w = worker(c, p)
            if action == "Register":
                require(not w or w["state"] in ("Revoked", "Offline"), 409)
                i = uid()
                keys[i] = secrets.token_urlsafe()
                c.exec_driver_sql("delete from ops_workers where p=?", (p,))
                c.exec_driver_sql(
                    "insert into ops_workers values(?,?,?,?,?,?)",
                    (i, p, now(), "Online", now(), digest(keys[i])),
                )
            elif action in ("Drain", "Resume worker", "Revoke"):
                require(w and w["id"] in keys, 409)
                if action == "Revoke":
                    keys.pop(w["id"])
                    c.exec_driver_sql(
                        "update ops_schedule set state='Expired',reason='Worker revoked' where p=? and state in ('Paused','Pending')",
                        (p,),
                    )
                c.exec_driver_sql(
                    "update ops_workers set state=? where p=?",
                    (
                        {
                            "Drain": "Draining",
                            "Resume worker": "Online",
                            "Revoke": "Revoked",
                        }[action],
                        p,
                    ),
                )
            elif action == "Read":
                require(
                    rows(c, "select id from audit where p=? and id=?", p, a.id), 404
                )
                c.exec_driver_sql(
                    "insert or ignore into ops_read values(?,?,?,?,?)",
                    (uid(), p, now(), member(), a.id),
                )
                return True
            elif action != "Test":
                match = rows(
                    c, "select * from ops_schedule where p=? and id=?", p, a.id
                )
                require(match, 404)
                s = match[0]
                if s["state"] == "Running" and action == "Cancel":
                    pass
                else:
                    require(s["state"] in ("Pending", "Paused"), 409)
                    setstate(
                        c,
                        s,
                        {"Cancel": "Cancelled", "Pause": "Paused", "Resume": "Pending"}[
                            action
                        ],
                    )
            audit(c, p, "Operations · " + action)
        if action in ("Revoke", "Cancel"):
            with engine.connect() as c:
                jobs = rows(
                    c,
                    "select job from ops_schedule where p=? and state='Running' and (id=? or ?='Revoke')",
                    p,
                    a.id,
                    action,
                )
            for row in jobs:
                try:
                    await app.state.ops_control(p, row["job"], "cancel")
                except HTTPException:
                    pass
        changed(p)
        return True

    @app.get(base + "/academy")
    def courses(p: str):
        with engine.connect() as c:
            project(c, p)
            history = rows(
                c,
                "select distinct lesson from ops_lessons where p=? and member=? and passed=1",
                p,
                member(),
            )
            return dict(
                lessons=[r[:4] for r in LESSONS], passed=[x["lesson"] for x in history]
            )

    @app.post(base + "/quiz")
    def quiz(p: str, a: Attempt):
        passed = LESSONS[a.lesson][4] == a.choice
        with engine.begin() as c:
            project(c, p)
            c.exec_driver_sql(
                "insert into ops_lessons values(?,?,?,?,?,?,?)",
                (uid(), p, now(), member(), a.lesson, passed, a.choice),
            )
            audit(c, p, "Academy attempt recorded")
        return passed
