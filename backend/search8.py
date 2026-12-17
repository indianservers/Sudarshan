"""Bounded operator-only search pages for the isolated browser matcher."""

import json
from typing import Literal
from fastapi import HTTPException, Query
from .db import engine, MODE
from .assessment import permitted
from .astra import allowed_finding


def eligible(cfg, row):
    try:
        return permitted(cfg, row)
    except (ValueError, TypeError):
        return False


def install(app, project, changed):
    @app.get("/api/{p}/search8")
    def page(
        p: str,
        source: Literal["HTTP", "Findings"],
        before: int = Query(2**63 - 1, ge=1, le=2**63 - 1),
    ):
        with engine.connect() as c:
            c.exec_driver_sql("begin")
            cfg = project(c, p)
            if source == "HTTP":
                sql = """select rowid as cursor,id,scheme,host,path,status,method,mime,note,
                    substr(body,1,8193) body from traffic where p=? and sid='' and rowid<?"""
            else:
                sql = """select rowid as cursor,id,title,data from documents where p=? and kind='finding' and rowid<?"""
            items = []
            clipped = False
            cursor = None
            for idx, row in enumerate(
                c.exec_driver_sql(
                    sql + " order by rowid desc limit 129", (p, before)
                ).mappings()
            ):
                if idx == 128:
                    cursor = row["cursor"] + 1
                    break
                if source == "HTTP":
                    if not eligible(cfg, row):
                        continue
                    title = (
                        f'{row["method"]} {row["scheme"]}://{row["host"]}{row["path"]}'
                    )
                    fields = {
                        "URL": title,
                        "Metadata": f'{row["status"]} {row["mime"]}',
                        "Notes": row["note"],
                        "Body": row["body"],
                    }
                else:
                    d = json.loads(row["data"])
                    if (
                        not d.get("assessmentFinding")
                        or d.get("mergedInto")
                        or not allowed_finding(cfg, d)
                        or MODE == "production"
                        and d.get("synthetic")
                    ):
                        continue
                    title = row["title"]
                    fields = {
                        "URL": d["endpoint"],
                        "Metadata": " ".join(
                            str(d.get(k, ""))
                            for k in ("rule", "severity", "status", "reviewer", "tags")
                        )
                        + " "
                        + title,
                        "Notes": d.get("notes", ""),
                        "Evidence": d.get("text", ""),
                    }
                clipped |= any(len(str(x)) > 8192 for x in fields.values())
                items.append(
                    dict(
                        id=row["id"],
                        title=title,
                        source=source,
                        fields={k: str(v or "")[:8192] for k, v in fields.items()},
                    )
                )
            return dict(items=items, before=cursor, clipped=clipped)

    @app.get("/api/{p}/search8/record/{ident}")
    def record(p: str, ident: str):
        with engine.connect() as c:
            c.exec_driver_sql("begin")
            cfg = project(c, p)
            row = (
                c.exec_driver_sql(
                    "select * from traffic where p=? and id=? and sid=''", (p, ident)
                )
                .mappings()
                .first()
            )
            if not row or not eligible(cfg, row):
                raise HTTPException(404)
            return dict(row)
