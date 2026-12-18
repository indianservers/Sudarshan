"""Read-only tool boundary and curated aggregate transformations."""

import json, secrets, hashlib, time, re
from collections import Counter
from fastapi import HTTPException, Header, Response
from pydantic import BaseModel, Field, ConfigDict
from .db import engine, rows, now, audit, uid
from .assessment import permitted, require
from .chakra import RULES
from .workbench import sensitive
from sdk.sudarshana_sdk import validate

TOOLS = {
    "project_summary": "Counts of scoped records",
    "traffic_summary": "Status distribution",
    "findings": "Rule and status references",
    "recent_http": "HTTP metadata without paths",
    "remediation": "Built-in remediation guidance",
    "assessment_summary": "Latest completed assessment - scoped outcome counts",
    "security_coverage": "Latest completed assessment - scoped built-in rule coverage",
    "read_http": "Scoped HTTP metadata by transaction UUID",
    "finding_evidence": "Evidence references by finding UUID",
}
BLOCKS = [
    "Status distribution",
    "Recent requests",
    "Finding review",
    "Remediation",
    "Compare last two",
    "Review coverage",
]
SYSTEMS = ["GitHub", "GitLab", "Azure DevOps", "Jira", "VS Code", "Codex", "Webhook"]
REGISTRY = {}
for name, category, perm, description in [
    (
        "Response census",
        "Reporting",
        "traffic.summary",
        "Group observed requests by response status.",
    ),
    (
        "Review balance",
        "Project management",
        "finding.summary",
        "Count rule observations by review status.",
    ),
    (
        "Method mix",
        "Data transformations",
        "traffic.summary",
        "Group HTTP observations by method.",
    ),
]:
    manifest = dict(
        name=name,
        category=category,
        permission=perm,
        version="1.0.0",
        sdk="1",
        description=description,
        author="Indian Servers",
        license="Bundled",
        source="backend/ext4.py",
    )
    REGISTRY[name] = {**manifest, "digest": validate(manifest)}


def snapshot(c, p, cfg):
    traffic = [
        dict(
            id=x["id"],
            status=x["status"],
            method=x["method"],
            ms=x["ms"],
            size=x["size"],
        )
        for x in rows(
            c,
            "select id,host,path,scheme,status,method,ms,size from traffic where p=? and sid='' order by t desc,rowid desc limit 500",
            p,
        )
        if permitted(cfg, x) and re.fullmatch("[A-Z]{1,15}", x["method"])
    ]
    rules = {r["id"]: r for r in RULES}
    findings = []
    for x in rows(
        c,
        "select id,data from documents where p=? and kind='finding' order by t desc limit 250",
        p,
    ):
        d = json.loads(x["data"])
        if (
            d.get("assessmentFinding") != x["id"]
            or d.get("mergedInto")
            or d.get("rule") not in rules
            or not all(isinstance(d.get(k), str) and d[k] for k in
                       ("host", "path", "endpoint", "status", "severity"))
            or not isinstance(d.get("links"), list)
            or not d["links"]
        ):
            continue
        if permitted(
            cfg,
            dict(host=d["host"], path=d["path"], scheme=d["endpoint"].split(":")[0]),
        ):
            findings.append(
                dict(
                    id=x["id"],
                    rule=d["rule"],
                    status=d["status"],
                    severity=d["severity"],
                    evidence=d["links"][0],
                    remediation=rules[d["rule"]]["remediation"],
                )
            )
    return traffic, findings


def summarize(t, f):
    return dict(
        project_summary=dict(requests=len(t), findings=len(f)),
        traffic_summary=dict(Counter(x["status"] for x in t)),
        findings=[{k: v for k, v in x.items() if k != "remediation"} for x in f[:25]],
        recent_http=t[:25],
        remediation=[dict(id=x["id"], guidance=x["remediation"]) for x in f[:25]],
    )


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    action: str
    name: str = Field("", max_length=100)
    digest: str = ""
    approved: bool = False
    choices: list[str] = Field(default_factory=list, max_length=10)
    location: str = Field("", max_length=160)


def sha(v):
    return hashlib.sha256(v.encode()).hexdigest()


LOOKUPS = {"read_http", "finding_evidence"}
IDENTIFIER = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"


def schema(tool):
    if tool in LOOKUPS:
        return dict(
            type="object",
            properties={"id": dict(type="string", pattern="^" + IDENTIFIER + "$")},
            required=["id"],
            additionalProperties=False,
        )
    return dict(type="object", properties={}, additionalProperties=False)


def read_tool(c, p, cfg, tool, args):
    if tool in LOOKUPS:
        if (
            not isinstance(args, dict)
            or set(args) != {"id"}
            or not isinstance(args["id"], str)
            or not re.fullmatch(IDENTIFIER, args["id"])
        ):
            return None
        t, f = snapshot(c, p, cfg)
        if tool == "read_http":
            return next((x for x in t if x["id"] == args["id"]), None)
        for finding in f:
            if finding["id"] != args["id"]:
                continue
            record = c.exec_driver_sql(
                "select data from documents where p=? and kind='evidence' and id=?",
                (p, finding["evidence"]),
            ).scalar()
            if (
                not record
                or json.loads(record).get("assessmentFinding") != finding["id"]
            ):
                return None
            return {
                **{
                    k: finding[k]
                    for k in ("id", "evidence", "rule", "status", "severity")
                },
                "condition": next(
                    r["description"] for r in RULES if r["id"] == finding["rule"]
                ),
            }
        return None
    if args != {}:
        return None
    if tool not in ("assessment_summary", "security_coverage"):
        return summarize(*snapshot(c, p, cfg))[tool]
    run = c.exec_driver_sql(
        "select id from assessments where p=? and state='Completed' order by finished desc,rowid desc limit 1",
        (p,),
    ).scalar()
    tally = Counter()
    coverage = {}
    builtin = {r["id"] for r in RULES}
    count = 0
    for x in rows(
        c, "select data from assessed_resources where p=? and run=? limit 100", p, run
    ):
        r = json.loads(x["data"])
        if not permitted(cfg, r):
            continue
        count += 1
        for check in r["checks"]:
            if check["rule"] in builtin and check["state"] in (
                "Passed",
                "N/A",
                "Observed",
                "Partial",
                "Manual",
            ):
                coverage.setdefault(check["rule"], Counter())[check["state"]] += 1
                tally[check["state"]] += 1
    result = {"run": run if count else None, "scopedRecords": count}
    result["outcomes" if tool == "assessment_summary" else "byRule"] = (
        tally if tool == "assessment_summary" else coverage
    )
    return result


def install(app, project, changed):
    @app.get("/api/{p}/ext")
    def view(p: str):
        with engine.connect() as c:
            cfg = project(c, p)
            t, f = snapshot(c, p, cfg)

            def recent(table):
                return rows(
                    c,
                    f"select * from {table} where p=? order by rowid desc limit 40",
                    p,
                )

            clients = rows(
                c,
                "select a.name,a.id,b.expires,b.revoked,b.uses from gateway_clients a join gateway_sessions b on a.id=b.client where a.p=? order by (b.revoked=0 and b.expires>unixepoch()) desc, a.rowid desc limit 40",
                p,
            )
            for client in clients:
                client["tools"] = [
                    x["tool"]
                    for x in rows(
                        c,
                        "select tool from gateway_permissions where p=? and client=?",
                        p,
                        client["id"],
                    )
                ]
            return dict(
                registry=list(REGISTRY.values()),
                grants=recent("extension_grants"),
                activity=recent("extension_activity"),
                blocks=BLOCKS,
                tools=TOOLS,
                clients=clients,
                systems=SYSTEMS,
                flows=recent("review_flows"),
                drafts=recent("developer_drafts"),
                findings=f,
                total=len(t),
            )

    @app.post("/api/{p}/ext")
    def act(p: str, a: Action):
        result = {}
        n = a.name
        require(not sensitive(n + " " + a.location))
        with engine.begin() as c:
            c.exec_driver_sql("begin immediate")
            cfg = project(c, p)
            sql = c.exec_driver_sql
            if a.action in ["Install", "Enable", "Disable", "Uninstall", "Run"]:
                require(n in REGISTRY)
                m = REGISTRY[n]
                require(a.digest == m["digest"], 409)
                if a.action == "Install":
                    require(a.approved, 403)
                    sql(
                        "insert or replace into extension_grants values(?,?,?,?,?,0)",
                        (uid(), p, now(), n, a.digest),
                    )
                elif a.action == "Uninstall":
                    sql("delete from extension_grants where p=? and name=?", (p, n))
                elif a.action == "Run":
                    require(
                        sql(
                            "select enabled from extension_grants where p=? and name=? and digest=?",
                            (p, n, a.digest),
                        ).scalar(),
                        403,
                    )
                    start = time.perf_counter()
                    t, f = snapshot(c, p, cfg)
                    field = "method" if n == "Method mix" else "status"
                    result = dict(
                        Counter(
                            x[field]
                            for x in (f if m["permission"] == "finding.summary" else t)
                        )
                    )
                    sql(
                        "insert into extension_activity values(?,?,?,?,?,?)",
                        (
                            uid(),
                            p,
                            now(),
                            n,
                            round((time.perf_counter() - start) * 1000, 3),
                            json.dumps(result),
                        ),
                    )
                else:
                    require(
                        sql(
                            "update extension_grants set enabled=? where name=? and p=? and digest=?",
                            (a.action == "Enable", n, p, a.digest),
                        ).rowcount,
                        404,
                    )
            elif a.action == "Issue":
                require(
                    a.approved
                    and re.fullmatch("[a-zA-Z0-9 _.-]{1,50}", n)
                    and a.choices
                    and set(a.choices) <= TOOLS.keys(),
                    403,
                )
                require(
                    sql(
                        "select count(*) from gateway_sessions where p=? and expires>? and revoked=0",
                        (p, now()),
                    ).scalar()
                    < 40,
                    429,
                )
                client = uid()
                token = secrets.token_urlsafe(32)
                sql(
                    "insert into gateway_clients values(?,?,?,?)", (client, p, now(), n)
                )
                sql(
                    "insert into gateway_sessions values(?,?,?,?,?,?,0,0,0)",
                    (uid(), p, now(), client, sha(token), now() + 3600),
                )
                for key in set(a.choices):
                    sql(
                        "insert into gateway_permissions values(?,?,?,?,?)",
                        (uid(), p, now(), client, key),
                    )
                result = {"token": token}
            elif a.action == "Revoke":
                require(
                    sql(
                        "update gateway_sessions set revoked=1 where p=? and client=?",
                        (p, n),
                    ).rowcount,
                    404,
                )
            elif a.action == "Flow":
                require(a.approved, 403)
                require(
                    0 < len(a.choices) == len(set(a.choices))
                    and set(a.choices) <= set(BLOCKS)
                )
                t, f = snapshot(c, p, cfg)
                summary = summarize(t, f)
                for step in a.choices:
                    i = BLOCKS.index(step)
                    if i < 4:
                        result[step] = summary[list(TOOLS)[i + 1]]
                    elif i == 4:
                        result[step] = (
                            dict(
                                latencyDelta=t[0]["ms"] - t[1]["ms"],
                                sizeDelta=t[0]["size"] - t[1]["size"],
                                references=[x["id"] for x in t[:2]],
                            )
                            if len(t) >= 2
                            else "Insufficient records"
                        )
                    else:
                        result[step] = dict(Counter(x["status"] for x in f))
                sql(
                    "insert into review_flows values(?,?,?,?,?)",
                    (
                        uid(),
                        p,
                        now(),
                        json.dumps(a.choices),
                        json.dumps(summary["project_summary"]),
                    ),
                )
            elif a.action == "Draft":
                require(
                    a.approved
                    and n in SYSTEMS
                    and len(a.choices) == 1
                    and re.fullmatch(r"[\w./:-]{1,160}", a.location)
                )
                t, f = snapshot(c, p, cfg)
                selected = next((x for x in f if x["id"] == a.choices[0]), None)
                require(selected, 403)
                sql(
                    "insert into developer_drafts values(?,?,?,?,?,?)",
                    (uid(), p, now(), n, a.location, selected["id"]),
                )
            else:
                raise HTTPException(422)
            audit(c, p, "Workspace - " + a.action)
        changed(p)
        return result

    @app.post("/mcp/{p}")
    def rpc(p: str, body: dict, authorization: str = Header("")):
        require(authorization.startswith("Bearer "), 401)
        with engine.begin() as c:
            c.exec_driver_sql("begin immediate")
            s = rows(
                c,
                "select * from gateway_sessions where p=? and digest=? and revoked=0 and expires>?",
                p,
                sha(authorization[7:]),
                now(),
            )
            require(s, 401)
            client = s[0]["client"]
            count = 1 + (s[0]["uses"] if s[0]["window"] == now() // 60 else 0)
            require(count <= 30, 429)
            c.exec_driver_sql(
                "update gateway_sessions set uses=?,window=? where id=?",
                (count, now() // 60, s[0]["id"]),
            )
            tools = [
                x["tool"]
                for x in rows(
                    c,
                    "select tool from gateway_permissions where p=? and client=?",
                    p,
                    client,
                )
            ]
            method = body.get("method")
            params = body.get("params", {})
            reply = dict(jsonrpc="2.0", id=body.get("id"))
            require(
                body.get("jsonrpc") == "2.0"
                and isinstance(params, dict)
                and type(reply["id"]) in [int, str, type(None)]
            )
            if method == "initialize":
                result = dict(
                    protocolVersion="2025-06-18",
                    serverInfo=dict(name="Sudarshana", version="1.0"),
                    capabilities=dict(tools={}),
                )
            elif method == "notifications/initialized":
                return Response(status_code=202)
            elif method == "ping":
                result = {}
            elif method == "tools/list":
                result = dict(
                    tools=[
                        dict(
                            name=k,
                            description=TOOLS[k],
                            inputSchema=schema(k),
                        )
                        for k in tools
                    ]
                )
            elif (
                method == "tools/call"
                and params.get("name") in tools
                and set(params) <= {"name", "arguments", "_meta"}
            ):
                method = params["name"]
                output = read_tool(
                    c, p, project(c, p), method, params.get("arguments", {})
                )
                if output is None:
                    audit(c, p, "MCP denied - " + client)
                    return dict(
                        **reply,
                        error=dict(code=-32602, message="Unsupported or denied"),
                    )
                result = dict(content=[dict(type="text", text=json.dumps(output))])
            else:
                audit(c, p, "MCP denied - " + client)
                return dict(
                    **reply, error=dict(code=-32602, message="Unsupported or denied")
                )
            audit(c, p, "MCP - " + method + " - " + client)
            return dict(**reply, result=result)
