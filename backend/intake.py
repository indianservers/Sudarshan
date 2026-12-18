"""Offline ingestion. Never connect to a URL supplied by an archive."""

import json, re
from datetime import datetime
from typing import Literal
from collections import Counter
from pydantic import BaseModel, ConfigDict, Field
from .db import MODE, engine, rows, now, audit, insert
from .assessment import permitted, require, dump, digest
from .chakra import analyze, RULES


def xss_controls(headers):
    policy = headers.get("content-security-policy", "").strip()
    notes = []
    if not policy:
        notes.append("Enforced CSP header absent")
    elif "," in policy:
        notes.append("Multiple CSP policies require manual review")
    else:
        directives = {}
        for part in policy.lower().split(";"):
            tokens = part.split()
            if tokens:
                directives.setdefault(tokens[0], set(tokens[1:]))
        scripts = directives.get("script-src", directives.get("default-src"))
        if scripts is None:
            notes.append("No script-src or default-src")
        sources = set().union(
            scripts or (), directives.get("script-src-elem", ()),
            directives.get("script-src-attr", ()),
        )
        if "'unsafe-inline'" in sources:
            notes.append("Review unsafe-inline keyword")
        if "'unsafe-eval'" in (scripts or ()):
            notes.append("Review unsafe-eval keyword")
        if sources & {"*", "https:", "http:", "data:"}:
            notes.append("Review broad script sources")
    if headers.get("x-content-type-options", "").strip().lower() != "nosniff":
        notes.append("nosniff absent")
    return notes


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
    protocol: Literal["", "HTTP/1.0", "HTTP/1.1", "HTTP/2", "HTTP/3", "h2", "h3"] = ""
    requestHeaders: list[list[str]] = Field(default_factory=list, max_length=16)
    numericId: bool | None = None
    captured: str = Field(max_length=60)
    headers: list[list[str]] = Field(max_length=128, strict=False)


class Batch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    authorized: Literal[True]
    completeHeaders: Literal[True]
    records: list[Observation] = Field(min_length=1, max_length=100)


def safe_headers(pairs):
    # Retain only standardized, bounded values. Ignore unknown and free-form fields.
    allowed = {
        "content-type": r"(?:application/(?:json|xml|soap\+xml|x-www-form-urlencoded)|text/(?:html|plain|css|xml)|image/(?:png|jpeg|webp))(?:;\s*charset=utf-8)?",
        "x-content-type-options": "nosniff",
        "x-frame-options": "deny|sameorigin",
        "sec-fetch-mode": "cors|no-cors|navigate|same-origin|websocket",
        "sec-fetch-site": "cross-site|same-origin|same-site|none",
        "content-encoding": "gzip|br|deflate|identity|zstd",
    }
    result = []
    for pair in pairs:
        require(len(pair) == 2)
        key, value = pair
        pattern = allowed.get(key.lower())
        if (
            pattern
            and len(value) <= 100
            and re.fullmatch(pattern, value, re.I | re.ASCII)
        ):
            result.append([key.lower(), value])
    return result


def prepare(cfg, item):
    r = item.model_dump()
    require(int(item.host.partition(":")[2] or 1) <= 65535)
    require(permitted(cfg, r), 403)
    if MODE == "production":
        hostname = item.host.partition(":")[0].lower().rstrip(".")
        # Project-approved local development archives are valid evidence.
        # Bundled fixture identifiers remain reserved.
        require(not hostname.endswith((".test", ".invalid")), 403)
        if hostname in {"localhost", "127.0.0.1"} or hostname.endswith(".localhost"):
            require(item.host.partition(":")[2] not in {"8877", "8878", "8879"}, 403)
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
    # Cookie values and raw policy strings are never persisted.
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
        protocol=item.protocol,
        requestHeaders=safe_headers(item.requestHeaders),
        responseHeaders=safe_headers(item.headers),
        **({"xssControls": xss_controls(headers)}
           if item.mime in ("text/html", "application/xhtml+xml")
           and item.method != "HEAD" and item.status >= 200
           and item.status not in (204, 205) and not 300 <= item.status < 400 else {}),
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
                if item.method == "POST":
                    from .post_summary import save_summary
                    save_summary(c, values[0], item.numericId)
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
