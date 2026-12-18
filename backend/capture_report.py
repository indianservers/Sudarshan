"""Summarize retained browser metadata and previously recorded HAR outcomes."""

import json
from datetime import datetime, timezone
from urllib.parse import urlsplit

from .assessment import permitted, require
from .db import rows

# A saved rule can be narrower than the deployment control it relates to.
RELATED = {
    "H01": ("enforcement", "CSP header presence"),
    "H02": ("frames", "Framing policy including X-Frame-Options"),
    "H03": ("mime", "MIME sniffing protection"),
    "H04": ("referrer", "Referrer policy presence"),
    "H06": ("hsts", "Positive HSTS lifetime"),
    "C01": ("secure", "Secure on recorded cookies"),
    "C02": ("httpOnly", "HttpOnly on recorded cookies"),
    "C03": ("sameSite", "SameSite on recorded cookies"),
    "P02": ("origins", "Wildcard origin"),
}


def attach_capture(c, cfg, report):
    url = urlsplit(report["site"])
    target = dict(scheme=url.scheme, host=url.netloc, path=url.path)
    require(permitted(cfg, target), 403)
    default = "443" if url.scheme == "https" else "80"
    alternate = url.netloc if url.port else url.netloc + ":" + default
    matches = rows(
        c,
        """
        select t.id,t.direction,t.t,t.method,t.status,m.data
        from traffic t left join observation_metadata m on t.id=m.id
        where t.p=? and t.host collate nocase in (?,?) and t.path=? and t.scheme=?
        and t.status between 100 and 599
        and (t.direction in ('Browser','Browser AJAX','Browser POST') or m.id is not null)
        order by t.t desc,t.rowid desc limit 1
    """,
        report["project"],
        url.netloc,
        alternate,
        url.path,
        url.scheme,
    )
    require(matches, 404)
    row = matches[0]
    meta = json.loads(row["data"]) if row["data"] else {}
    archive = meta.get("source") == "Operator-imported HAR"
    require(
        archive or row["direction"] in ("Browser", "Browser POST", "Browser AJAX"), 404
    )
    source = "Imported HAR" if archive else row["direction"]
    timestamp = datetime.fromtimestamp(row["t"], timezone.utc).isoformat()
    report.update(
        source="capture",
        title="Recorded response",
        trafficId=row["id"],
        method=f"{source} | {timestamp} | {row['method']} | HTTP status {row['status']} | Record {row['id']}. Latest exact URL match. A single recorded response cannot establish site-wide policy. No new request was sent.",
    )
    items = {i["key"]: i for i in report["results"]}
    items["https"].update(
        status="Recorded",
        actual=url.scheme.upper() + " response recorded",
        action="Transport enforcement and redirects remain unverified. "
        + items["https"]["action"],
    )
    if archive:
        for result in meta.get("checks", []):
            rule = result.get("rule")
            state = result.get("state")
            if rule not in RELATED or state not in ("Passed", "Observed"):
                continue
            key, label = RELATED[rule]
            items[key].update(
                status="Recorded",
                actual=f"{rule} | {label} | Saved result: {state}",
                action="Review the saved result in its original context. "
                + items[key]["action"],
            )
        report[
            "method"
        ] += " Saved rule outcomes apply only to this sample. Observed means the recorded rule flagged a condition. Passed does not certify the broader control."
    else:
        stored = c.exec_driver_sql(
            "select data from policy_reviews where id=? and p=?",
            ("browser-" + row["id"], report["project"]),
        ).scalar()
        if stored:
            snapshot = json.loads(stored)
            report["diagnostics"] = snapshot["diagnostics"]
            report["method"] += " " + snapshot["method"]
        else:
            report["method"] += " No diagnostic summary was retained for this response."
    for item in items.values():
        if item["status"] == "Unknown":
            item["action"] = (
                "No applicable saved result for this control. " + item["action"]
            )
    report["counts"] = {
        s: sum(i["status"] == s for i in items.values())
        for s in ("Recorded", "Unknown")
    }
