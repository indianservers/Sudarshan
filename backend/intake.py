"""Offline ingestion. Never connect to a URL supplied by an archive."""

import json, re
from datetime import datetime
from typing import Literal
from collections import Counter
from pydantic import BaseModel, ConfigDict, Field
from .db import MODE, engine, rows, now, audit, insert
from .assessment import permitted, require, dump, digest
from .chakra import analyze, RULES


class Observation(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    host: str = Field(pattern=r"^[a-zA-Z0-9.-]+(:[1-9][0-9]{0,4})?$", max_length=260)
    path: str = Field(pattern=r"^/[a-zA-Z0-9_./-]{0,239}$")
    scheme: Literal["http", "https"]
    method: str = Field(pattern="^[A-Z]{1,15}$")
    status: int = Field(ge=100, le=599)
    ms: int = Field(ge=0, le=86400000)
    size: int = Field(ge=0, le=2**53 - 1)
    mime: str = Field(pattern=r"^[a-z0-9.+_-]+/[a-z0-9.+_-]+$", max_length=120)
    captured: str = Field(max_length=60)
    headers: list[list[str]] = Field(max_length=128, strict=False)


class Batch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    authorized: Literal[True]
    completeHeaders: Literal[True]
    records: list[Observation] = Field(min_length=1, max_length=100)


def prepare(cfg, item):
    r = item.model_dump()
    require(int(item.host.partition(":")[2] or 1) <= 65535)
    require(permitted(cfg, r), 403)
    if MODE == "production":
        hostname = item.host.partition(":")[0].lower().rstrip(".")
        require(
            hostname not in {"localhost", "127.0.0.1", "::1"}
            and not hostname.endswith((".test", ".invalid", ".localhost")),
            403,
        )
    try:
        captured = datetime.fromisoformat(item.captured)
        require(captured.tzinfo is not None)
        stamp = int(captured.timestamp())
        require(0 < stamp <= now() + 300)
    except (ValueError, OverflowError, OSError):
        require(False)
    headers = {}
    for pair in item.headers:
        require(len(pair) == 2)
        key, value = pair
        key = key.lower()
        require(bool(re.fullmatch(r"[a-z0-9_-]{1,128}", key)))
        require(len(value) <= 8192 and not re.search(r"[\r\n]", value))
        if key == "set-cookie":
            headers.setdefault(key, []).append(value)
        elif key in {
            "content-type",
            "content-security-policy",
            "x-frame-options",
            "x-content-type-options",
            "referrer-policy",
            "permissions-policy",
            "strict-transport-security",
            "server",
            "x-powered-by",
            "cache-control",
            "access-control-allow-origin",
            "location",
            "deprecation",
            "sunset",
        }:
            require(key not in headers)
            headers[key] = value
    require(headers, 422)
    # Only derived, fixed-vocabulary check outcomes survive this request.
    checks = analyze(dict(r, headers=headers, body=""))
    values = insert(
        None,
        None,
        stamp,
        item.host,
        item.path,
        item.method,
        item.status,
        item.ms,
        item.size,
        item.mime,
        "",
        scheme=item.scheme,
    )
    return values, dict(
        source="Operator-imported HAR",
        captured=stamp,
        checks=checks,
        versions={rule["id"]: rule["version"] for rule in RULES},
    )


def install(app, project, changed):
    @app.post("/api/{p}/observations")
    def ingest(p: str, batch: Batch):
        with engine.begin() as c:
            c.exec_driver_sql("begin immediate")
            cfg = project(c, p)
            ids = []
            for item in batch.records:
                values, metadata = prepare(cfg, item)
                values = list(values)
                values[1] = p
                c.exec_driver_sql(
                    "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    tuple(values),
                )
                c.exec_driver_sql(
                    "insert into observation_metadata values(?,?)",
                    (values[0], dump(metadata)),
                )
                ids.append(values[0])
            audit(
                c,
                p,
                f"Imported {len(ids)} HAR observations · operator attested scope and header completeness",
            )
        changed(p)
        return ids

    @app.get("/api/{p}/reports/{run}")
    def export(p: str, run: str):
        with engine.begin() as c:
            project(c, p)
            runs = rows(c, "select * from assessments where p=? and id=?", p, run)
            require(runs, 404)
            a = runs[0]
            require(a["finished"] is not None, 409)
            plan = json.loads(a["plan"])
            records = [
                json.loads(x["data"])
                for x in rows(
                    c,
                    "select data from assessed_resources where p=? and run=? order by rowid",
                    p,
                    run,
                )
            ]
            counts = Counter(
                check["state"] for record in records for check in record["checks"]
            )
            report = dict(
                mode=MODE,
                project=p,
                run=run,
                state=a["state"],
                started=a["t"],
                finished=a["finished"],
                scopeHash=plan["scope"],
                source=plan["source"],
                rules=plan["rules"],
                planned=plan["total"],
                evaluated=len(records),
                counts=counts,
                records=records,
                limitations="Offline review only. Imported metadata is operator supplied. Partial and N/A checks do not establish compliance.",
            )
            audit(c, p, "Generated assessment report " + run)
        return dict(report=report, sha256=digest(report))
