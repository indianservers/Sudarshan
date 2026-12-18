"""Persist only bounded counters and fixed response categories, grouped by origin."""

import json
from statistics import median
from datetime import datetime, timezone
from .db import uid, now
from typing import Literal
from pydantic import BaseModel, ConfigDict, ValidationError


class Summary(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    headerCount: int
    encoding: Literal[
        "unspecified", "gzip", "br", "deflate", "identity", "zstd", "other"
    ]
    cache: Literal[
        "unspecified", "no-store", "no-cache", "private", "public", "max-age", "other"
    ]
    cookies: int
    secure: int
    httpOnly: int
    partitioned: int
    lifetime: int
    strict: int
    lax: int
    none: int
    other: int


def timing_fields(values, scheme):
    if not isinstance(values, dict):
        return {}
    fields = {}
    for k, label in {
        "dns": "DNS lookup",
        "connect": "Connection including TLS",
        "handshake": "TLS handshake",
        "firstByte": "Request to first byte",
        "transfer": "Response transfer",
        "elapsed": "Total request",
    }.items():
        v = values.get(k)
        if (
            type(v) is int
            and 0 <= v <= 86400000
            and (scheme == "https" or k != "handshake")
        ):
            fields[label] = f"{v} ms"
    if scheme == "https":
        protocol = values.get("protocol")
        fields["Negotiated TLS"] = (
            protocol
            if protocol in ("TLS 1.0", "TLS 1.1", "TLS 1.2", "TLS 1.3")
            else "Unavailable"
        )
        for k, label in (
            ("validFrom", "Certificate valid from"),
            ("validTo", "Certificate valid until"),
        ):
            v = values.get(k)
            if type(v) is int and 0 < v < 253402300800:
                fields[label] = datetime.fromtimestamp(v, timezone.utc).isoformat()
    return fields


def save_performance(c, p, site, values):
    scheme = site.split(":")[0]
    fields = timing_fields(values, scheme)
    if "Total request" not in fields:
        return False
    # Freeze the comparison at capture time, scoped to the same project and app.
    prior = c.exec_driver_sql(
        "select data from policy_reviews where p=? and site=? and id like 'timing-%' order by created desc,rowid desc limit 99",
        (p, site),
    )
    samples = [values["elapsed"]]
    for row in prior:
        previous = json.loads(row[0]).get("elapsedMs")
        if type(previous) is int and 0 <= previous <= 86400000:
            samples.append(previous)
    fields["Recent page loads"] = str(len(samples))
    if len(samples) > 1:
        fields["Change from previous"] = f"{samples[0]-samples[1]:+d} ms"
        fields["Median request time"] = f"{median(samples):g} ms"
    if len(samples) >= 20:
        fields["95th percentile"] = f"{sorted(samples)[(95*len(samples)-1)//100]} ms"
    report = dict(
        elapsedMs=values["elapsed"],
        id="timing-" + uid(),
        project=p,
        site=site,
        created=now(),
        source="diagnostics",
        title="Page load timings",
        method="Completed browser navigation. Times are network measurements, not full rendering times. Reused connections may omit DNS or handshake times. TLS details describe this connection only. Comparison includes up to 100 recent page loads for this app path and its subpaths. The 95th percentile uses nearest rank after 20 samples.",
        diagnostics=fields,
        results=[],
        counts={},
    )
    store(c, report)
    return True


class ScriptControls(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    nosniff: bool
    policy: Literal["absent", "single", "multiple"]
    directives: dict[
        Literal["script-src", "default-src", "script-src-elem", "script-src-attr"],
        list[Literal["'unsafe-inline'", "'unsafe-eval'", "*", "http:", "https:", "data:"]],
    ]

    def notes(self):
        from .intake import xss_controls

        policy = ";".join(" ".join([k, *v]) for k, v in self.directives.items())
        return xss_controls({
            "content-security-policy": {"absent": "", "multiple": ",", "single": policy or "other"}[self.policy],
            "x-content-type-options": "nosniff" if self.nosniff else "",
        })


def save_diagnostics(c, item, summary, timings=None, controls=None):
    rid, p, t, host, _, method, status, ms, size, mime, _, _, kind, scheme, *_ = item
    if (
        kind not in ("Browser", "Browser AJAX", "Browser POST")
        or not 100 <= status <= 599
    ):
        return
    fields = {
        "Transport": scheme.upper(),
        "Response": f"{method if method in ('GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS') else 'Other'} · HTTP {status}",
        "Media type": (
            mime
            if mime
            in (
                "text/html",
                "application/json",
                "text/plain",
                "application/xml",
                "application/octet-stream",
                "text/xml",
                "text/css",
                "text/javascript",
                "application/javascript",
                "application/pdf",
            )
            else "Other"
        ),
        "Elapsed": f"{ms} ms",
        "Body size": f"{size} bytes" if size else "Empty or unavailable",
    }
    try:
        d = Summary.model_validate(summary)
    except ValidationError:
        d = None
    if (
        d
        and 0 <= d.cookies <= d.headerCount <= 65535
        and all(
            0 <= v <= d.cookies
            for v in (
                d.secure,
                d.httpOnly,
                d.partitioned,
                d.lifetime,
                d.strict,
                d.lax,
                d.none,
                d.other,
            )
        )
        and d.strict + d.lax + d.none + d.other == d.cookies
    ):
        fields.update(
            {
                "Header fields": str(d.headerCount),
                "Content encoding": d.encoding,
                "Cache directive (selected)": d.cache,
                "Set-Cookie fields": str(d.cookies),
            }
        )
        if d.cookies:
            fields.update(
                {
                    "Secure": str(d.secure),
                    "HttpOnly": str(d.httpOnly),
                    "Partitioned": str(d.partitioned),
                    "Expires or Max-Age": str(d.lifetime),
                    "SameSite": f"Strict {d.strict} · Lax {d.lax} · None {d.none} · Other or unspecified {d.other}",
                }
            )
    else:
        fields["Header and cookie summary"] = "Unavailable"
    fields.update(timing_fields(timings, scheme))
    report = dict(
        id="browser-" + rid,
        project=p,
        site=f"{scheme}://{host}/",
        created=t,
        trafficId=rid,
        source="diagnostics",
        title=f"{kind} · HTTP {status}",
        method="Response metadata only. Cookie counts describe Set-Cookie fields, including repeated or deletion instructions. They do not indicate browser acceptance. Names, values, request paths and raw headers are omitted from this snapshot.",
        diagnostics=fields,
        results=[],
        counts={},
    )
    if (controls is not None and kind == "Browser" and method != "HEAD"
            and mime in ("text/html", "application/xhtml+xml")
            and status >= 200 and status not in (204, 205) and not 300 <= status < 400):
        try:
            report["xssControls"] = ScriptControls.model_validate(controls).notes()
        except ValidationError:
            pass
    store(c, report)


def store(c, report):
    c.exec_driver_sql(
        "insert into policy_reviews(id,p,created,title,data,site) values(?,?,?,?,?,?)",
        (
            report["id"],
            report["project"],
            report["created"],
            report["title"],
            json.dumps(report),
            report["site"],
        ),
    )
