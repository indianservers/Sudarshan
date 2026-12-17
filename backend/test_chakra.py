"""Fixed synthetic oracle. No network activity, values, or detection rates for real sites."""

import json
from .chakra import analyze, discover, FIXTURES, RULES

EXPECTED = {
    "/account": "H01 H02 H03 H04 H05 C01 C02 C03 C04 D02 P01 B02",
    "/api/legacy": "D03 D04 P02 A02 A04",
    "/help": "B01",
    "/error": "D01",
    "/assets/site.js": "D04",
}


def test_lab_oracle():
    observed = set()
    expected = {(path, r) for path, rs in EXPECTED.items() for r in rs.split()}
    for path, record in FIXTURES.items():
        result = analyze(record)
        assert len(result) == len(RULES) == 24
        observed.update((path, r["rule"]) for r in result if r["state"] == "Observed")
        assert "fictional" not in json.dumps(result)
    assert len(expected) == 20
    assert not expected - observed, "Missed a synthetic observation"
    assert not observed - expected, "Unexpected synthetic observation"


def test_offline_graph():
    paths = set()
    pending = ["/"]
    while pending:
        path = pending.pop()
        if path not in paths:
            paths.add(path)
            pending.extend(discover(FIXTURES[path])["links"])
    assert paths == set(FIXTURES)
    assert discover(FIXTURES["/catalog"]) == dict(
        links=["/api/legacy", "/api/products"],
        forms=["POST /account"],
        parameters=["page", "quantity"],
    )
    result = discover(
        dict(
            FIXTURES["/"],
            body='<a href="//other.invalid/"></a><a href="/%2e%2e/file"></a><form action="/submit" method="POST"></form><a href="/catalog?key=PRIVATE"></a><a href="/catalog"></a>',
        )
    )
    assert result == dict(
        links=["/catalog"], forms=["POST /submit"], parameters=["key"]
    )


def test_missing_capture_is_not_failure():
    record = dict(FIXTURES["/"], headers=None)
    assert all(x["state"] in ("N/A", "Partial", "Passed") for x in analyze(record))
    assert analyze(record)[0]["state"] == "Partial"


def test_declarative_header():
    rule = dict(id="CUSTOM", header="X-Test", expected="Alpha")
    record = dict(FIXTURES["/"], headers={"x-TEST": "alpha"})
    assert analyze(record, [rule])[0]["state"] == "Passed"
    assert analyze(record, [dict(rule, expected="beta")])[0]["state"] == "Observed"
    assert not analyze(record, [dict(rule, enabled=False)])


def test_cookie_attributes_and_redaction():
    record = dict(
        FIXTURES["/"],
        headers={
            "Set-Cookie": [
                "cookie=PRIVATE; SameSite=None; HttpOnly",
                "other=safe; Secure; SameSite=Lax; HttpOnly",
            ]
        },
    )
    rows = analyze(record)
    assert "PRIVATE" not in json.dumps(rows)
    assert {
        r["rule"]
        for r in rows
        if r["state"] == "Observed" and r["rule"].startswith("C")
    } == {"C01", "C03"}


def test_partial_bodies_and_tls():
    record = dict(
        FIXTURES["/api/products"], scheme="https", host="shop.test", body="{" * 65537
    )
    result = {r["rule"]: r["state"] for r in analyze(record)}
    assert result["A01"] == "Partial" and result["H06"] == "Observed"
    record["headers"] = {"Strict-Transport-Security": "max-age=3600"}
    assert next(r for r in analyze(record) if r["rule"] == "H06")["state"] == "Passed"
