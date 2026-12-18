"""Project-owned offline assessment plans. No URL fetcher or executable rules."""

import asyncio, hashlib, json
from datetime import date
from .scope6 import valid_grant
from urllib.parse import urlsplit
from typing import Literal
from fastapi import HTTPException
from pydantic import BaseModel, Field, ConfigDict
from .db import require_lab, MODE
from .db import engine, now, uid, audit, rows
from .chakra import RULES, FIXTURES, discover, analyze
from .workbench import sensitive

ACTIVE = ("Queued", "Discovering", "Assessing", "Paused")


def dump(o):
    return json.dumps(o, sort_keys=True, separators=(",", ":"))


def digest(o):
    return hashlib.sha256(dump(o).encode()).hexdigest()


def require(value, status=422):
    if not value:
        raise HTTPException(status)


class Input(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, str_max_length=1000
    )


class Plan(Input):
    title: str = Field(min_length=1, max_length=100)
    source: Literal["Lab", "Traffic"]
    profile: str = Field(min_length=1, max_length=80)
    ruleIds: list[str] = Field(min_length=1, max_length=64)
    limit: int = Field(25, ge=1, le=100)
    host: str = ""
    transaction: str = ""


class Approval(Input):
    token: str
    approved: bool


class Custom(Input):
    name: str = Field(min_length=2, max_length=70)
    header: str = Field(pattern="^[A-Za-z0-9-]{1,60}$")
    expected: str = Field("", max_length=128)
    description: str = Field(min_length=1)
    remediation: str = Field(min_length=1)
    severity: Literal["Informational", "Low", "Medium"]
    enabled: bool = True


class Review(Input):
    status: Literal[
        "Needs Review",
        "Confirmed",
        "Resolved",
        "False Positive",
        "Retest Required",
        "Observation",
    ]
    reviewer: str = Field("", max_length=80)
    notes: str = ""
    due: str = ""
    tags: str = ""
    severity: Literal["Critical", "High", "Medium", "Low", "Informational", "Unrated"]
    confidence: str = Field(max_length=60)
    links: list[str] = Field(default_factory=list, max_length=100)
    reason: str = ""


def permitted(cfg, r):
    if cfg.get("archived"):
        return False
    try:
        u = urlsplit(r["scheme"] + "://" + r["host"])
        port = u.port
    except ValueError:
        return False
    if u.netloc != r["host"] or port == 0 or u.netloc.endswith(":"):
        return False
    if (
        not u.hostname
        or u.username is not None
        or u.password is not None
        or r["scheme"] not in ("http", "https")
    ):
        return False
    path = r["path"]
    if not path.startswith("/") or any(
        x in path for x in ["%", "..", "//", chr(92), "?", "#"]
    ):
        return False
    ok = False
    for a in cfg["rules"]:
        if (
            a["host"].lower().rstrip(".") != u.hostname.rstrip(".")
            or a["scheme"] != r["scheme"]
            or a["port"] != (u.port or (443 if u.scheme == "https" else 80))
        ):
            continue
        if a.get("exclude") and path.startswith(a["exclude"]):
            return False
        if path != a["path"] and not path.startswith(a["path"].rstrip("/") + "/"):
            continue
        if a["state"] == "Excluded":
            return False
        if valid_grant(a, MODE == "production"):
            ok = True
    return ok


def settings(c, p):
    versions = rows(
        c, "select * from assessment_settings where p=? order by rowid desc", p
    )
    latest = {}
    for v in versions:
        v["data"] = json.loads(v["data"])
        latest.setdefault((v["kind"], v["name"]), v)
    return versions, list(latest.values())


def catalog(c, p):
    return RULES + [
        v["data"]
        for v in settings(c, p)[1]
        if v["kind"] == "rule" and v["data"]["enabled"]
    ]


def add_event(c, p, j, msg):
    c.exec_driver_sql(
        "insert into assessment_events values(?,?,?,?,?)", (uid(), p, now(), j, msg)
    )


def history(c, p, i, j, data):
    c.exec_driver_sql(
        "insert into finding_history values(?,?,?,?,?,?)",
        (uid(), p, now(), i, j, dump(data)),
    )


def identify(p, r, rule, check):
    return digest(
        [
            p,
            bool(r.get("fixture") or r.get("simulated")),
            r["scheme"],
            r["host"].lower(),
            r["method"],
            r["path"],
            rule["id"],
            rule["version"],
            r.get("metadata", {}).get("source"),
            rule["category"],
            rule.get("header"),
            rule.get("expected"),
            check["evidence"],
        ]
    )


def validate_primary(i, finding, evidence):
    require(evidence.get("assessmentFinding") == i)
    for field in (
        "rule",
        "ruleVersion",
        "transaction",
        "captured",
        "assessmentId",
        "text",
        "endpoint",
        "method",
        "provenance",
    ):
        require(finding.get(field) and finding[field] == evidence.get(field))
    require(not finding.get("synthetic") and not evidence.get("synthetic"))


def archive_check(metadata, rule):
    code = rule["id"]
    unavailable = dict(
        rule=code, state="Partial", evidence="Rule unavailable for this archive version"
    )
    versions = metadata.get("versions")
    checks = metadata.get("checks")
    if not isinstance(versions, dict) or versions.get(code) != rule["version"]:
        return unavailable
    if not isinstance(checks, list):
        return unavailable
    matches = [x for x in checks if isinstance(x, dict) and x.get("rule") == code]
    if len(matches) != 1:
        return unavailable
    item = matches[0]
    if item.get("state") not in ("Observed", "Passed", "N/A", "Partial"):
        return unavailable
    if not isinstance(item.get("evidence"), str) or not item["evidence"].strip():
        return unavailable
    return dict(rule=code, state=item["state"], evidence=item["evidence"])


def record_finding(c, p, j, r, rule, check):
    require(check.get("rule") == rule["id"] and check.get("state") == "Observed")
    require(isinstance(check.get("evidence"), str) and check["evidence"].strip())
    metadata = r.get("metadata", {})
    captured = metadata.get("captured", r.get("t"))
    if MODE == "production":
        require(metadata.get("source") and captured and r.get("id"), 403)
        require(check == archive_check(metadata, rule), 403)
    provenance = dict(
        assessmentId=j,
        transaction=r["id"],
        captured=captured,
        ruleVersion=rule["version"],
    )
    key = identify(p, r, rule, check)
    prev = rows(
        c,
        "select d.* from finding_keys k join documents d on d.id=k.document and d.p=k.p where k.p=? and k.fingerprint=?",
        p,
        key,
    )
    t = now()
    if prev:
        i = prev[0]["id"]
        data = json.loads(prev[0]["data"])
        event = "Reobserved"
        if data["status"] == "Resolved":
            event = "Recurrence"
            data["status"] = "Retest Required"
        data.update(last=t, count=data["count"] + 1)
        c.exec_driver_sql(
            "update documents set data=?,t=? where id=? and p=?", (dump(data), t, i, p)
        )
    else:
        i = uid()
        eid = uid()
        event = "Observed"
        endpoint = r["scheme"] + "://" + r["host"] + r["path"]
        evidence = dict(
            **provenance,
            rule=rule["id"],
            method=r["method"],
            text=check["evidence"],
            endpoint=endpoint,
            folder="Chakra",
            assessmentFinding=i,
            synthetic=None if r.get("metadata") else True,
            provenance=r.get("metadata", {}).get("source", "Lab or seeded record"),
            type="HTTP transaction",
            severity=rule["severity"],
            status="Observation",
            links=[],
        )
        data = dict(
            **provenance,
            rule=rule["id"],
            category=rule["category"],
            severity=rule["severity"],
            confidence=rule["confidence"],
            status="Needs Review",
            host=r["host"],
            path=r["path"],
            endpoint=endpoint,
            method=r["method"],
            first=t,
            last=t,
            count=1,
            reviewer="",
            notes="",
            due="",
            tags="",
            folder="Chakra",
            assessmentFinding=i,
            synthetic=None if r.get("metadata") else True,
            provenance=r.get("metadata", {}).get("source", "Lab or seeded record"),
            links=[eid],
            text=check["evidence"],
            remediation=rule["remediation"],
            description=rule["description"],
            fingerprint=key,
        )
        for doc, kind, title, obj in [
            (eid, "evidence", rule["name"], evidence),
            (i, "finding", rule["name"], data),
        ]:
            c.exec_driver_sql(
                "insert into documents values(?,?,?,?,?,?)",
                (doc, p, t, kind, title, dump(obj)),
            )
        c.exec_driver_sql(
            "insert into finding_keys values(?,?,?,?,?)", (uid(), p, t, key, i)
        )
    history(
        c,
        p,
        i,
        j,
        dict(
            event=event,
            status=data["status"],
            severity=data["severity"],
            version=rule["version"],
            evidence=check["evidence"],
            transaction=r["id"],
            captured=captured,
            rule=rule["id"],
        ),
    )
    return i


def install(app, project, changed):
    live = {}
    with engine.begin() as c:
        c.exec_driver_sql(
            "update assessments set state='Cancelled',finished=?,reason='Service restart' where finished is null",
            (now(),),
        )

    def resources(c, p, cfg, plan):
        if plan.source == "Lab":
            require_lab()
            require(not plan.host and not plan.transaction)
            src = list(FIXTURES.values())
        else:
            sql = "select * from traffic where p=? and sid=''"
            params = [p]
            if plan.transaction:
                sql += " and id=?"
                params.append(plan.transaction)
            if plan.host:
                sql += " and host=?"
                params.append(plan.host)
            src = rows(c, sql + " order by t desc,rowid desc limit 1000", *params)
        seen = set()
        out = []
        for r in src:
            identity = (r["scheme"], r["host"], r["path"], r["method"])
            if identity in seen or not permitted(cfg, r):
                continue
            if plan.source == "Traffic":
                data = c.exec_driver_sql(
                    "select data from observation_metadata where id=?", (r["id"],)
                ).scalar()
                if not data and MODE == "production":
                    continue
                r["metadata"] = json.loads(data) if data else {}
                r["simulated"] = not data
            seen.add(identity)
            out.append(dict(r, headers=r.get("headers")))
            if len(out) == plan.limit:
                break
        require(out, 403)
        return out

    def prepare(c, p, plan):
        cfg = project(c, p)
        require(not sensitive(dump(plan.model_dump())))
        rules = [r for r in catalog(c, p) if r["id"] in plan.ruleIds]
        require(len(rules) == len(set(plan.ruleIds)))
        src = resources(c, p, cfg, plan)
        meta = {
            **plan.model_dump(),
            "rules": rules,
            "total": len(src),
            "targets": [
                {k: r[k] for k in ["method", "scheme", "host", "path"]} for r in src
            ],
            "scope": digest(cfg["rules"]),
        }
        return meta, src, digest([p, meta, src])

    @app.post("/api/{p}/assess/preview")
    def preview(p: str, plan: Plan):
        with engine.begin() as c:
            meta, src, token = prepare(c, p, plan)
            return dict(**meta, token=token)

    @app.post("/api/{p}/assess/profiles")
    def profiles(p: str, plan: Plan):
        require(not sensitive(dump(plan.model_dump())))
        with engine.begin() as c:
            project(c, p)
            require(set(plan.ruleIds) <= {r["id"] for r in catalog(c, p)})
            persist(c, p, "profile", plan.profile, plan.model_dump())
        changed(p)
        return True

    def persist(c, p, kind, name, data):
        version = c.exec_driver_sql(
            "select coalesce(max(version),0)+1 from assessment_settings where p=? and kind=? and name=?",
            (p, kind, name),
        ).scalar()
        if kind == "rule":
            data["version"] = str(version)
        c.exec_driver_sql(
            "insert into assessment_settings values(?,?,?,?,?,?,?)",
            (uid(), p, now(), kind, name, version, dump(data)),
        )
        audit(c, p, "Chakra · " + kind + " saved")

    @app.post("/api/{p}/assess/rules")
    def customize(p: str, custom: Custom, save: bool = False):
        require_lab()
        require(not sensitive(dump(custom.model_dump())))
        require(
            custom.header.lower()
            not in ("set-cookie", "cookie", "authorization", "proxy-authorization")
        )
        rule = dict(
            **custom.model_dump(),
            id="LOCAL-" + digest(custom.name)[:12],
            version="preview",
            category="Headers",
            confidence="Requires review",
            owasp="A05:2021",
            reference="",
            protocols=["https", "http"],
        )
        with engine.begin() as c:
            project(c, p)
            result = [
                dict(path=r["path"], checks=analyze(r, [rule]))
                for r in FIXTURES.values()
            ]
            if save:
                persist(c, p, "rule", custom.name, rule)
        if save:
            changed(p)
        return result

    def transition(p, j, state, reason=""):
        with engine.begin() as c:
            if not c.exec_driver_sql(
                "update assessments set state=?,finished=?,reason=? where p=? and id=? and finished is null",
                (state, None if state in ACTIVE else now(), reason, p, j),
            ).rowcount:
                return
            add_event(c, p, j, state + " " + reason)
            if state not in ACTIVE:
                audit(c, p, "Chakra · " + state)
        changed(p)

    async def run(p, j, meta, src, gate):
        try:
            async with asyncio.timeout(120):
                await gate.wait()
                transition(p, j, "Discovering")
                lookup = {r["id"]: r for r in meta["rules"]}
                for index, r in enumerate(src):
                    await asyncio.sleep(0.12)
                    await gate.wait()
                    with engine.begin() as c:
                        c.exec_driver_sql("BEGIN IMMEDIATE")
                        cfg = project(c, p)
                        require(
                            meta["scope"] == digest(cfg["rules"]) and permitted(cfg, r),
                            403,
                        )
                        if r.get("id") and meta["source"] == "Traffic":
                            require(
                                rows(
                                    c,
                                    "select id from traffic where p=? and id=?",
                                    p,
                                    r["id"],
                                ),
                                403,
                            )
                        detail = discover(r)
                        detail["links"] = [
                            x
                            for x in detail["links"]
                            if permitted(cfg, {**r, "path": x})
                        ]
                        results = analyze(r, meta["rules"])
                        metadata = r.get("metadata", {})
                        if metadata:
                            results = [
                                archive_check(metadata, rule) for rule in meta["rules"]
                            ]
                        r = dict(r, id=r.get("id") or uid())
                        for check in results:
                            if check["state"] == "Observed":
                                check["finding"] = record_finding(
                                    c, p, j, r, lookup[check["rule"]], check
                                )
                        record = dict(
                            **meta["targets"][index],
                            id=r["id"],
                            provenance=metadata.get("source", "Lab or seeded record"),
                            captured=metadata.get("captured", r.get("t")),
                            synthetic=None if metadata else True,
                            status=r["status"],
                            mime=r["mime"],
                            checks=results,
                            **detail,
                        )
                        c.exec_driver_sql(
                            "insert into assessed_resources values(?,?,?,?,?)",
                            (uid(), p, now(), j, dump(record)),
                        )
                        c.exec_driver_sql(
                            "update assessments set state='Assessing' where p=? and id=?",
                            (p, j),
                        )
                        add_event(
                            c,
                            p,
                            j,
                            "Evaluated " + str(len(results)) + " checks · " + r["path"],
                        )
                    changed(p)
                transition(p, j, "Completed")
        except asyncio.CancelledError:
            transition(p, j, "Cancelled")
        except HTTPException:
            transition(p, j, "Cancelled", "Scope or input changed")
        except Exception:
            transition(p, j, "Failed", "Processing failed or timed out")
        finally:
            live.pop(j, None)

    @app.post("/api/{p}/assess/start")
    async def start(p: str, plan: Plan, approval: Approval):
        require(approval.approved, 403)
        require(len(live) < 4 and not any(x[0] == p for x in live.values()), 429)
        with engine.begin() as c:
            meta, src, token = prepare(c, p, plan)
            require(token == approval.token, 409)
            j = uid()
            c.exec_driver_sql(
                "insert into assessments values(?,?,?,?,?,?,?)",
                (j, p, now(), "Queued", dump({**meta, "approval": token}), None, ""),
            )
            add_event(c, p, j, "Plan approved · queued")
            audit(c, p, "Chakra · approved")
        gate = asyncio.Event()
        gate.set()
        live[j] = (p, gate, asyncio.create_task(run(p, j, meta, src, gate)))
        changed(p)
        return j

    async def cancel(j):
        if j not in live:
            return
        p, _, task = live[j]
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        transition(p, j, "Cancelled")
        live.pop(j, None)

    async def stop():
        for j in list(live):
            await cancel(j)

    app.state.stop_assessments = stop

    @app.post("/api/{p}/assess/{j}/{action}")
    async def control(p: str, j: str, action: Literal["pause", "resume", "cancel"]):
        require(j in live and live[j][0] == p, 404)
        if action == "cancel":
            await cancel(j)
        else:
            gate = live[j][1]
            if action == "pause":
                gate.clear()
            else:
                gate.set()
            transition(p, j, "Paused" if action == "pause" else "Assessing")
        return True

    @app.get("/api/{p}/assess/transaction/{i}")
    def original(p: str, i: str):
        with engine.connect() as c:
            match = rows(c, "select * from traffic where p=? and id=?", p, i)
            require(match, 404)
            return match[0]

    @app.get("/api/{p}/assess")
    def index(p: str):
        with engine.connect() as c:
            project(c, p)
            runs = rows(
                c, "select * from assessments where p=? order by rowid desc limit 50", p
            )
            for a in runs:
                a.update(json.loads(a.pop("plan")))
                a.pop("approval", None)
                a["resources"] = [
                    {**json.loads(r["data"]), "t": r["t"]}
                    for r in rows(
                        c,
                        "select * from assessed_resources where p=? and run=? order by rowid",
                        p,
                        a["id"],
                    )
                ]
                a["events"] = rows(
                    c,
                    "select t,message from assessment_events where p=? and run=? order by rowid",
                    p,
                    a["id"],
                )
            logs = {}
            for r in rows(
                c, "select * from finding_history where p=? order by rowid desc", p
            ):
                logs.setdefault(r["document"], []).append(
                    {**json.loads(r["data"]), "t": r["t"], "run": r["run"]}
                )
            findings = []
            for f in rows(
                c,
                "select * from documents where p=? and kind='finding' order by rowid desc",
                p,
            ):
                findings.append(
                    dict(
                        dict(
                            first=f["t"],
                            last=f["t"],
                            host="",
                            path="",
                            category="Manual",
                            rule="",
                            count=1,
                            reviewer="",
                            due="",
                            notes="",
                            tags="",
                            status="Observation",
                            severity="Unrated",
                            confidence="Unassessed",
                            links=[],
                            remediation="",
                            description="",
                            method="",
                            text="",
                            endpoint="",
                        )
                        | json.loads(f["data"]),
                        id=f["id"],
                        title=f["title"],
                        history=logs.get(f["id"], []),
                    )
                )
            versions, latest = settings(c, p)
            return dict(
                assessments=runs,
                findings=findings,
                rules=catalog(c, p),
                versions=versions,
                profiles=[v["data"] for v in latest if v["kind"] == "profile"],
            )

    def finding(c, p, i):
        f = rows(
            c, "select data from documents where p=? and id=? and kind='finding'", p, i
        )
        require(f, 404)
        return json.loads(f[0]["data"])

    def update(c, p, i, data, action):
        c.exec_driver_sql(
            "update documents set data=?,t=? where p=? and id=?",
            (dump(data), now(), p, i),
        )
        history(
            c,
            p,
            i,
            None,
            dict(
                event=action,
                status=data.get("status", "Observation"),
                reason=data.get("reason", ""),
                severity=data.get("severity"),
                reviewer=data.get("reviewer", ""),
                due=data.get("due", ""),
            ),
        )
        audit(c, p, "Chakra · review updated")

    @app.post("/api/{p}/review/{i}")
    def review(p: str, i: str, change: Review):
        with engine.begin() as c:
            old = finding(c, p, i)
            data = change.model_dump()
            require(not sensitive(dump(data)))
            if change.due:
                try:
                    date.fromisoformat(change.due)
                except ValueError:
                    raise HTTPException(422)
            if (
                change.status == "Confirmed" and old.get("status") != "Confirmed"
            ) or change.severity != old.get("severity", "Unrated"):
                require(change.reason.strip())
            if old.get("assessmentFinding"):
                require(old["links"][:1] == change.links[:1])
            if MODE == "production":
                require(change.links and old.get("rule"))
                if change.status == "Confirmed":
                    require(change.reviewer.strip() and change.reason.strip())
                    require(old.get("assessmentFinding") == i)
                    primary = rows(
                        c,
                        "select data from documents where p=? and id=? and kind='evidence'",
                        p,
                        change.links[0],
                    )
                    require(primary, 404)
                    evidence = json.loads(primary[0]["data"])
                    validate_primary(i, old, evidence)
                    source = rows(
                        c,
                        "select t.host,t.scheme,t.path,t.method,t.t,m.data from traffic t "
                        "join observation_metadata m on m.id=t.id where t.p=? and t.id=?",
                        p,
                        old["transaction"],
                    )
                    require(source and permitted(project(c, p), source[0]), 403)
                    original = source[0]
                    require(
                        original["t"] == old["captured"]
                        and original["method"] == old["method"]
                    )
                    require(
                        original["scheme"] + "://" + original["host"] + original["path"]
                        == old["endpoint"]
                    )
                    archived = json.loads(original["data"])
                    rule = next((r for r in RULES if r["id"] == old["rule"]), None)
                    require(rule and rule["version"] == old["ruleVersion"])
                    check = archive_check(archived, rule)
                    require(
                        check["state"] == "Observed"
                        and check["evidence"] == old["text"]
                    )
            for link in change.links:
                require(
                    rows(
                        c,
                        "select id from documents where p=? and id=? and kind='evidence'",
                        p,
                        link,
                    ),
                    404,
                )
            update(c, p, i, old | data, "Review")
        changed(p)
        return True

    @app.post("/api/{p}/merge/{i}/{into}")
    def merge(p: str, i: str, into: str):
        with engine.begin() as c:
            left, right = finding(c, p, i), finding(c, p, into)
            require(
                i != into
                and not left.get("mergedInto")
                and not right.get("mergedInto")
                and not left.get("mergedFrom")
            )
            left["mergedInto"] = into
            right["mergedFrom"] = right.get("mergedFrom", []) + [i]
            right["links"] = list(
                dict.fromkeys(right.get("links", []) + left.get("links", []))
            )
            require(len(right["links"]) <= 100)
            update(c, p, i, left, "Merged into " + into)
            update(c, p, into, right, "Linked duplicate " + i)
        changed(p)
        return True

    app.state.ops_preview = preview
    app.state.ops_start = start
    app.state.ops_control = control
