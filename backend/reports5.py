"""Scoped report compilation and control review. No external actions."""

import json, io, csv, html, re
from typing import Literal
from datetime import date, datetime, timezone
from collections import Counter
from fastapi.responses import Response
from pydantic import BaseModel, Field, ConfigDict
from .db import engine, rows, audit, uid, now, MODE
from .astra import snapshot, rules, clean
from .assessment import require, dump
from .privacy import redact

kinds = [
    "Executive assessment",
    "Technical assessment",
    "API review",
    "Individual finding",
    "Remediation",
    "Retest",
    "Compliance evidence",
    "Historical comparison",
    "Security posture",
]
sections = [
    "Executive summary",
    "Scope and methodology",
    "Coverage",
    "Findings",
    "Remediation",
    "Control evidence",
    "Conclusion",
]
formats = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "html": "text/html",
    "csv": "text/csv",
    "json": "application/json",
    "sarif": "application/sarif+json",
}


class Version(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, str_max_length=128, strict=True
    )
    id: str = ""
    version: int = Field(default=0, ge=0)


class Design(Version):
    kind: str = kinds[0]
    title: str = Field(min_length=1)
    header: str = "Indian Servers Pvt. Ltd."
    footer: str = "Confidential"
    summary: str = Field(default="", max_length=3000)
    conclusion: str = Field(default="", max_length=2000)
    sections: list[str] = Field(
        default_factory=lambda: sections.copy(), min_length=1, max_length=7
    )
    selected: list[str] = Field(default_factory=list, max_length=100)
    evidence: bool = True


class Control(Version):
    framework: Literal[
        "OWASP ASVS", "OWASP WSTG", "NIST", "ISO 27001", "PCI DSS", "Internal"
    ]
    edition: str = Field(min_length=1)
    ref: str = Field(min_length=1)
    title: str = Field(min_length=1)
    owner: str = ""
    state: Literal[
        "Passed",
        "Failed",
        "Partially assessed",
        "Not assessed",
        "Not applicable",
        "Requires manual review",
    ] = "Not assessed"
    notes: str = Field(default="", max_length=1000)
    evidence: str = ""
    exception: str = ""
    expiry: str = ""
    mandatory: bool = True


class Gate(Version):
    critical: bool = True
    high: bool = True
    controls: bool = True
    coverage: int = Field(default=80, ge=0, le=100)


def sanitized(v):
    return clean(redact(re.sub(r"[\x00-\x08\x0b-\x1f]", " ", v)))


def load(c, p, table):
    return [
        dict(json.loads(x["data"]), id=x["id"], version=x["version"], updated=x["t"])
        for x in rows(
            c, f"select * from {table} where p=? order by t desc,rowid desc", p
        )
    ]


def summary(c, p, project):
    cfg = project(c, p)
    require(not cfg.get("archived"), 403)
    fs, runs = snapshot(c, p, cfg)
    valid = {f["evidence"] for f in fs}
    controls = load(c, p, "controls5")
    for x in controls:
        if x["evidence"] and x["evidence"] not in valid:
            x.update(evidence="", state="Requires manual review")
    gates = load(c, p, "gates5")
    g = gates[0] if gates else Gate().model_dump()
    checks = runs[0]["checks"] if runs else Counter()
    complete = checks["Passed"] + checks["Observed"]
    total = complete + checks["Partial"] + checks["Manual"]
    coverage = complete * 100 // total if total else None
    reasons = []
    for severity in ("Critical", "High"):
        if g[severity.lower()] and any(
            f["severity"] == severity and f["status"] == "Confirmed" for f in fs
        ):
            reasons.append("Confirmed " + severity + " finding")
    if g["controls"]:
        if not any(x["mandatory"] for x in controls):
            reasons.append("No mandatory control set")
        if any(
            x["mandatory"] and x["state"] not in ("Passed", "Not applicable")
            for x in controls
        ):
            reasons.append("Mandatory controls unresolved")
    if coverage is None or coverage < g["coverage"]:
        reasons.append("Insufficient coverage")
    if (
        c.exec_driver_sql(
            "select count(*) from documents where p=? and kind='finding'", (p,)
        ).scalar()
        > 2000
    ):
        reasons.append("Finding window exceeded")
    return dict(
        mode=MODE,
        findings=fs,
        runs=runs,
        controls=controls,
        gate=g,
        coverage=coverage,
        reasons=reasons,
        passed=not reasons,
    )


def compile_report(d, data, p):
    require(
        d.kind in kinds
        and len(set(d.sections)) == len(d.sections)
        and set(d.sections) <= set(sections)
    )
    fs = [f for f in data["findings"] if f["id"] in d.selected]
    require(len(fs) == len(d.selected), 403)
    if d.kind == kinds[3]:
        require(len(fs) == 1)
    if d.kind == kinds[7]:
        require(len(data["runs"]) >= 2)
    lines = {x: [] for x in sections}
    lines[sections[0]] = [
        sanitized(d.summary),
        f"{len(fs)} selected findings. {sum(f['status']=='Confirmed' for f in fs)} confirmed.",
        ", ".join(f"{k} {v}" for k, v in Counter(f["severity"] for f in fs).items()),
    ]
    lines[sections[1]] = [
        f"Project {p}",
        "Review of stored project evidence and currently eligible built-in assessment findings. Selection is limited to 100 items. Coverage describes the latest eligible completed assessment. No certification or live testing is implied.",
    ]
    for r in data["runs"][: 2 if d.kind == kinds[7] else 1]:
        lines[sections[2]].append(
            f"{r['id']} · {datetime.fromtimestamp(r['t'],timezone.utc).date()} UTC · {r['source']} · {r['resources']} resources · "
            + ", ".join(f"{k} {v}" for k, v in r["checks"].items())
        )
    for f in fs:
        lines[sections[3]].append(
            f"{f['rule']} · {f['name']} · {f['severity']} · {f['status']} · {f['count']} observations"
            + (" · Synthetic" if f["synthetic"] else " · Imported")
            + (" · Evidence " + f["evidence"] if d.evidence else "")
        )
        lines[sections[4]].append(f["rule"] + " · " + rules[f["rule"]]["remediation"])
    for x in data["controls"]:
        lines[sections[5]].append(
            f"{x['framework']} {x['edition']} · {x['ref']} · {x['title']} · {x['state']}"
            + (
                " · Evidence " + x["evidence"]
                if d.evidence
                and x["evidence"]
                and any(f["evidence"] == x["evidence"] for f in fs)
                else ""
            )
        )
    lines[sections[6]] = [sanitized(d.conclusion)]
    return dict(
        title=sanitized(d.title),
        kind=d.kind,
        header=sanitized(d.header),
        footer=sanitized(d.footer),
        mode=MODE,
        project=p,
        sections=[
            dict(name=k, items=list(filter(None, lines[k])) or ["No recorded content."])
            for k in d.sections
        ],
    )


def render(fmt, r, fs):
    require(fmt in formats)
    title = r["title"]
    tagline = " · ".join([r["header"], r["kind"], r["mode"].upper(), "SUDARSHANA"])
    footer = r["footer"]
    table = (
        [["Section", "Content"], [title, tagline]]
        + [[s["name"], line] for s in r["sections"] for line in s["items"]]
        + [["Footer", footer]]
    )
    out = io.BytesIO()
    if fmt == "json":
        return dump(r).encode()
    if fmt == "sarif":
        results = [
            dict(
                ruleId=f["rule"],
                level="error" if f["severity"] in ("High", "Critical") else "warning",
                message=dict(text=f["name"]),
                properties=dict(finding=f["id"], severity=f["severity"]),
            )
            for f in fs
            if f["status"] == "Confirmed"
        ]
        return dump(
            dict(
                version="2.1.0",
                runs=[
                    dict(
                        tool=dict(driver=dict(name="SUDARSHANA")),
                        results=results,
                        properties=dict(mode=MODE),
                    )
                ],
            )
        ).encode()
    if fmt == "html":
        esc = html.escape
        return (
            "<!doctype html><meta charset=utf-8><title>"
            + esc(title)
            + "</title><style>body{font:16px/1.6 system-ui;color:#1d334f;margin:5% auto;width:85%;overflow-wrap:anywhere}h2{color:#2059b0;break-after:avoid}p{white-space:pre-wrap}</style><h1>"
            + esc(title)
            + "</h1>"
            + esc(tagline)
            + "".join(
                "<h2>"
                + esc(s["name"])
                + "</h2>"
                + "".join("<p>" + esc(x) + "</p>" for x in s["items"])
                for s in r["sections"]
            )
            + "<footer>"
            + esc(footer)
            + "</footer>"
        ).encode()
    if fmt in ("csv", "xlsx"):
        table = [
            [
                ("'" + v if v.lstrip().startswith(("=", "+", "-", "@")) else v)
                for v in row
            ]
            for row in table
        ]
        if fmt == "csv":
            stream = io.StringIO()
            csv.writer(stream).writerows(table)
            return stream.getvalue().encode("utf-8-sig")
        from openpyxl import Workbook
        from openpyxl.styles import Alignment

        w = Workbook()
        sheet = w.active
        for row in table:
            sheet.append(row)
        sheet.column_dimensions["A"].width = 34
        sheet.column_dimensions["B"].width = 100
        sheet.freeze_panes = "A2"
        for row in sheet:
            for cell in row:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
        w.save(out)
    elif fmt == "docx":
        from docx import Document

        doc = Document()
        doc.sections[0].header.paragraphs[0].text = tagline
        doc.sections[0].footer.paragraphs[0].text = footer
        doc.add_heading(title, 0)
        for s in r["sections"]:
            doc.add_heading(s["name"], 1)
            for v in s["items"]:
                doc.add_paragraph(v)
        doc.save(out)
    else:
        from reportlab.platypus import SimpleDocTemplate, Paragraph
        from reportlab.lib.styles import getSampleStyleSheet

        doc = SimpleDocTemplate(out, title=title)
        styles = getSampleStyleSheet()

        def par(v, k):
            return Paragraph(html.escape(v).replace("\n", "<br/>"), styles[k])

        def number(canvas, doc):
            canvas.setFont("Helvetica", 8)
            canvas.drawString(55, 35, footer[:80])
            canvas.drawRightString(535, 35, str(doc.page))

        story = [par(title, "Title"), par(tagline, "BodyText")]
        for s in r["sections"]:
            story.append(par(s["name"], "Heading2"))
            story.extend(par(v, "BodyText") for v in s["items"])
        doc.build(story, onFirstPage=number, onLaterPages=number)
    return out.getvalue()


def install(app, project, changed):
    from . import policy_reviews
    policy_reviews.install(app, project, changed)
    base = "/api/{p}/reports5"

    @app.get(base)
    def state(p: str):
        with engine.connect() as c:
            return dict(
                **summary(c, p, project),
                reports=load(c, p, "reports5"),
                kinds=kinds,
                sections=sections,
                formats=list(formats),
            )

    @app.get(base + "/gate")
    def evaluate(p: str):
        with engine.connect() as c:
            data = summary(c, p, project)
            return {
                k: data[k] for k in ("mode", "passed", "reasons", "coverage", "gate")
            }

    def save(p, d, table):
        with engine.begin() as c:
            c.exec_driver_sql("begin immediate")
            data = summary(c, p, project)
            if table == "reports5":
                compile_report(d, data, p)
            if table == "controls5":
                require(
                    not d.evidence
                    or any(x["evidence"] == d.evidence for x in data["findings"]),
                    403,
                )
                require(d.state != "Passed" or d.notes or d.evidence)
                require(not d.exception or d.expiry)
                if d.expiry:
                    try:
                        date.fromisoformat(d.expiry)
                    except ValueError:
                        require(False)
            body = d.model_dump(exclude={"id", "version"})
            payload = dump(
                {
                    k: sanitized(v) if isinstance(v, str) and k != "evidence" else v
                    for k, v in body.items()
                }
            )
            i = d.id or uid()
            if d.id:
                require(
                    c.exec_driver_sql(
                        f"update {table} set t=?,version=version+1,data=? where p=? and id=? and version=?",
                        (now(), payload, p, i, d.version),
                    ).rowcount,
                    409,
                )
            else:
                require(len(load(c, p, table)) < (1 if table == "gates5" else 100), 409)
                c.exec_driver_sql(
                    f"insert into {table} values(?,?,?,?,?)", (i, p, now(), 1, payload)
                )
            audit(c, p, "Saved " + table + " " + i)
        changed(p)
        return i

    @app.post(base + "/report")
    def design(p: str, d: Design):
        return save(p, d, "reports5")

    @app.post(base + "/control")
    def control(p: str, d: Control):
        return save(p, d, "controls5")

    @app.post(base + "/gate")
    def gate(p: str, d: Gate):
        return save(p, d, "gates5")

    @app.post(base + "/preview")
    def preview(p: str, d: Design):
        with engine.connect() as c:
            return compile_report(d, summary(c, p, project), p)

    @app.post(base + "/export/{fmt}")
    def export(p: str, fmt: str, d: Design):
        with engine.begin() as c:
            data = summary(c, p, project)
            report = compile_report(d, data, p)
            require(fmt in formats)
            if fmt == "sarif":
                require("Findings" in d.sections)
            audit(c, p, "Requested report export " + fmt)
        payload = render(
            fmt, report, [f for f in data["findings"] if f["id"] in d.selected]
        )
        return Response(
            payload,
            media_type=formats[fmt],
            headers={"Content-Disposition": f'attachment; filename="assessment.{fmt}"'},
        )
