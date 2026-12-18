from .assessment import archive_check, identify, record_finding
from .chakra import FIXTURES, RULES, analyze
import json
import pytest
from sqlalchemy import create_engine


def cases(rule):
    code = rule["id"]
    home = FIXTURES["/"]
    product = FIXTURES["/api/products"]
    if code == "H06":
        return dict(home, host="internal.test", scheme="https"), dict(
            home,
            host="internal.test",
            scheme="https",
            headers={"Strict-Transport-Security": "max-age=3600"},
        )
    if code == "C05":
        return (
            dict(home, headers={"Set-Cookie": "test=PRIVATE; Max-Age=3600"}),
            FIXTURES["/account"],
        )
    if code == "P03":
        redirect = FIXTURES["/redirect"]
        return dict(redirect, headers={"Location": "https://other.invalid/"}), redirect
    if code == "A01":
        return dict(product, body="{"), product
    if code == "A03":
        return dict(FIXTURES["/auth"], status=200), FIXTURES["/auth"]
    path = {
        "D01": "/error",
        "B01": "/help",
        "A02": "/api/legacy",
        "D03": "/api/legacy",
        "D04": "/api/legacy",
        "P02": "/api/legacy",
        "A04": "/api/legacy",
    }.get(code, "/account")
    return FIXTURES[path], (
        product
        if code in ("C01", "C02", "C03", "C04", "P01", "D03", "A02", "A04")
        else home
    )


@pytest.mark.parametrize("rule", RULES, ids=lambda r: r["id"])
def test_matrix(rule):
    positive, negative = cases(rule)
    observed, passed = [analyze(x, [rule])[0] for x in (positive, negative)]
    assert observed["state"] == "Observed"
    assert passed["state"] == "Passed"
    for row in (observed, passed):
        assert row["rule"] == rule["id"]
        assert row["evidence"].strip()
        assert "PRIVATE" not in row["evidence"]
    meta = dict(versions={rule["id"]: rule["version"]}, checks=[observed])
    assert archive_check(meta, rule) == observed
    for checks in ([observed, passed], [dict(observed, evidence=" ")]):
        result = archive_check(dict(meta, checks=checks), rule)
        assert result["state"] == "Partial" and result["evidence"]
    assert archive_check(meta, dict(rule, version="future"))["state"] == "Partial"


def test_trace(monkeypatch):
    from . import assessment

    monkeypatch.setattr(assessment, "MODE", "production")
    rule = RULES[0]
    check = analyze(FIXTURES["/account"], [rule])[0]
    meta = dict(
        versions={rule["id"]: rule["version"]},
        checks=[check],
        source="Operator-imported HAR",
        captured=100,
    )
    r = dict(
        host="internal.test",
        scheme="https",
        path="/",
        method="GET",
        metadata=meta,
        id="row",
    )
    assert identify("p", r, rule, check) != identify(
        "p", r, dict(rule, version="next"), check
    )
    with create_engine("sqlite://").begin() as c:
        c.exec_driver_sql("create table documents(id,p,t,kind,title,data)")
        c.exec_driver_sql("create table finding_keys(id,p,t,fingerprint,document)")
        c.exec_driver_sql("create table finding_history(id,p,t,finding,job,data)")
        i = record_finding(c, "p", "job", r, rule, check)
        assert record_finding(c, "p", "later", dict(r, id="another"), rule, check) == i
        docs = [
            json.loads(row[0])
            for row in c.exec_driver_sql("select data from documents")
        ]
        assert len(docs) == 2
        for doc in docs:
            assert doc["assessmentId"] == "job" and doc["transaction"] == "row"
            assert doc["captured"] == 100 and doc["ruleVersion"] == rule["version"]
        assert (
            json.loads(
                c.exec_driver_sql(
                    "select data from finding_history where job='later'"
                ).scalar()
            )["transaction"]
            == "another"
        )
        with pytest.raises(assessment.HTTPException):
            record_finding(c, "p", "job", r, rule, dict(check, evidence="different"))

        evidence, finding = docs
        assessment.validate_primary(i, finding, evidence)
        for key in (
            "assessmentFinding",
            "text",
            "ruleVersion",
            "transaction",
            "captured",
            "assessmentId",
            "endpoint",
        ):
            with pytest.raises(assessment.HTTPException):
                assessment.validate_primary(
                    i, finding, dict(evidence, **{key: "mismatch"})
                )
