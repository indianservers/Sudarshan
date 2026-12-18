import json
from .browser_diagnostics import save_diagnostics
from .db import insert


def test_browser_reports(tmp_path):
    from sqlalchemy import create_engine

    db = create_engine("sqlite:///" + str(tmp_path / "privacy.db"))
    summary = dict(
        headerCount=6,
        encoding="gzip",
        cache="private",
        cookies=2,
        secure=1,
        httpOnly=1,
        partitioned=0,
        lifetime=1,
        strict=0,
        lax=1,
        none=1,
        other=0,
    )
    with db.begin() as c:
        c.exec_driver_sql(
            "create table policy_reviews(id text primary key,p text,created integer,title text,data text,site text)"
        )
        for i, entry in enumerate(
            [
                summary,
                dict(summary, extra="PRIVATE"),
                dict(summary, secure=99),
                None,
                dict(summary, encoding="PRIVATE"),
            ]
        ):
            item = insert(
                c,
                "p",
                123,
                "localhost:4000",
                "/PRIVATE",
                "GET",
                200,
                10,
                100,
                "text/PRIVATE",
                "PRIVATE",
                direction="Browser",
            )
            save_diagnostics(c, item, entry)
    db.dispose()
    with db.connect() as c:
        reports = [
            json.loads(row[0])
            for row in c.exec_driver_sql(
                "select data from policy_reviews order by rowid"
            )
        ]
        assert len(reports) == 5
        assert reports[0]["site"] == "http://localhost:4000/"
        assert reports[0]["diagnostics"]["Secure"] == "1"
        for r in reports[1:]:
            assert r["diagnostics"]["Header and cookie summary"] == "Unavailable"
    db.dispose()
    assert b"PRIVATE" not in (tmp_path / "privacy.db").read_bytes()


def test_internal_scope_and_page_timings(tmp_path):
    from .browser_session import performance_allowed
    from .browser_diagnostics import save_performance, timing_fields
    from sqlalchemy import create_engine

    rule = dict(
        host="portal.internal",
        port=8443,
        scheme="https",
        path="/app",
        state="Approved",
        contact="Team",
        reference="Owner",
        expires="2099-01-01",
        exclude="/app/private",
    )
    cfg = {"rules": [rule]}
    origin = "https://portal.internal:8443"
    assert performance_allowed(cfg, origin, "/app/details")
    for path in [
        "/application",
        "/app/private",
        "/app/../outside",
        "/app?secret",
        "/app/%2f",
    ]:
        assert not performance_allowed(cfg, origin, path)
    for host in [
        "https://portal.internal",
        "http://portal.internal:8443",
        "https://other.internal:8443",
    ]:
        assert not performance_allowed(cfg, host, "/app")
    assert not performance_allowed(
        {"rules": [dict(rule, expires="2001-01-01")]}, origin, "/app"
    )
    assert not performance_allowed(
        {"rules": [dict(rule, state="Pending")]}, origin, "/app"
    )
    assert not performance_allowed(dict(cfg, archived=True), origin, "/app")
    db = create_engine("sqlite:///" + str(tmp_path / "history.db"))
    sample = dict(
        elapsed=177,
        transfer=22,
        dns=None,
        protocol="TLS 1.3",
        validFrom=1750000000,
        validTo=1790000000,
        issuer="PRIVATE",
        cookie="PRIVATE",
    )
    with db.begin() as c:
        c.exec_driver_sql(
            "create table policy_reviews(id text primary key,p text,created integer,title text,data text,site text)"
        )
        assert save_performance(c, "project", origin + "/app", sample)
        assert not save_performance(
            c, "project", origin + "/app", dict(sample, elapsed=-1)
        )
    db.dispose()
    with db.connect() as c:
        data = c.exec_driver_sql("select data from policy_reviews").scalar_one()
        report = json.loads(data)
        assert "PRIVATE" not in data and "DNS lookup" not in data
        assert report["diagnostics"]["Total request"] == "177 ms"
        assert report["diagnostics"]["Negotiated TLS"] == "TLS 1.3"
        assert report["diagnostics"]["Certificate valid until"].endswith("+00:00")
        assert report["site"] == origin + "/app"
    db.dispose()
    assert "Negotiated TLS" not in timing_fields(sample, "http")
    with db.begin() as c:
        for n in range(1, 21):
            save_performance(c, "project", origin + "/other", {"elapsed": n})
        save_performance(c, "different", origin + "/other", {"elapsed": 9999})
        row = c.exec_driver_sql(
            "select data from policy_reviews where p='project' order by rowid desc limit 1"
        ).scalar_one()
        metrics = json.loads(row)["diagnostics"]
        assert metrics["Recent page loads"] == "20"
        assert metrics["Change from previous"] == "+1 ms"
        assert metrics["Median request time"] == "10.5 ms"
        assert metrics["95th percentile"] == "19 ms"
    db.dispose()
