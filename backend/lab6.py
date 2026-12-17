"""Recheck five known responses in the in-process training application only."""

from time import perf_counter
import json
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, StrictBool
from .db import engine, require_lab, audit, insert, now, uid, rows
from .assessment import permitted

HOST = "127.0.0.1:8877"
ROUTES = {
    "/products": 200,
    "/html": 200,
    "/cookies": 200,
    "/redirect": 302,
    "/auth": 401,
}


class Consent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    approved: StrictBool


def eligible(cfg):
    return all(
        permitted(cfg, dict(host=HOST, path=path, scheme="http")) for path in ROUTES
    )


def install(app, project, changed):
    import lab

    base = "/api/{p}/lab6"

    @app.get(base)
    def latest(p: str):
        require_lab()
        with engine.connect() as c:
            if not eligible(project(c, p)):
                return None
            saved = rows(
                c,
                "select data from documents where p=? and kind='lab6' order by rowid desc limit 1",
                p,
            )
            if not saved:
                return None
            result = json.loads(saved[0]["data"])
            if any(
                not rows(
                    c,
                    "select 1 from traffic where p=? and id=? and path=? and host=?",
                    p,
                    x["traffic"],
                    x["path"],
                    HOST,
                )
                for x in result["checks"]
            ):
                return None
            return result

    @app.post(base)
    def run(p: str, consent: Consent):
        require_lab()

        def guard(c):
            if (
                not consent.approved
                or p not in app.state.lab_running
                or not eligible(project(c, p))
            ):
                raise HTTPException(403)
            if rows(
                c,
                "select id from documents where p=? and kind='lab6' and t>?",
                p,
                now() - 3,
            ):
                raise HTTPException(429)

        with engine.connect() as c:
            guard(c)
        checks = []
        records = []
        t = now()
        with TestClient(lab.app, base_url="http://" + HOST) as client:
            for path, status in ROUTES.items():
                with engine.connect() as c:
                    guard(c)
                client.cookies.clear()
                start = perf_counter()
                res = client.get(path, follow_redirects=False)
                elapsed = round((perf_counter() - start) * 1000)
                mime = res.headers.get("content-type", "").split(";")[0]
                traffic = insert(
                    None,
                    p,
                    now(),
                    HOST,
                    path,
                    "GET",
                    res.status_code,
                    elapsed,
                    len(res.content),
                    mime,
                    res.text,
                )
                records.append(traffic)

                def record(rule, expected, observed):
                    checks.append(
                        dict(
                            path=path,
                            rule=rule,
                            expected=expected,
                            observed=observed,
                            passed=expected == observed,
                            traffic=traffic[0],
                        )
                    )

                record("HTTP status", str(status), str(res.status_code))
                if path == "/products":
                    record("API media type", "application/json", mime)
                if path == "/html":
                    record(
                        "X-Content-Type-Options",
                        "nosniff",
                        res.headers.get("x-content-type-options", "Absent").lower(),
                    )
                if path == "/redirect":
                    record(
                        "Redirect destination",
                        "/products",
                        res.headers.get("location", "Absent"),
                    )
                if path == "/cookies":
                    attrs = [
                        x.strip().lower()
                        for x in res.headers.get("set-cookie", "").split(";")[1:]
                    ]
                    record(
                        "Cookie HttpOnly",
                        "Present",
                        "Present" if "httponly" in attrs else "Absent",
                    )
                    record(
                        "Cookie SameSite",
                        "lax",
                        next(
                            (x[9:] for x in attrs if x.startswith("samesite=")),
                            "Absent",
                        ),
                    )
        result = dict(
            id=uid(),
            t=t,
            passed=sum(x["passed"] for x in checks),
            total=len(checks),
            checks=checks,
        )
        with engine.begin() as c:
            c.exec_driver_sql("begin immediate")
            guard(c)
            c.exec_driver_sql(
                "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", records
            )
            c.exec_driver_sql("delete from documents where p=? and kind='lab6'", (p,))
            c.exec_driver_sql(
                "insert into documents values(?,?,?,?,?,?)",
                (
                    result["id"],
                    p,
                    t,
                    "lab6",
                    "Local configuration checks",
                    json.dumps(result),
                ),
            )
            audit(c, p, "Training configuration review " + result["id"])
        changed(p)
        return result
