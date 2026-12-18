from .scope6 import valid_grant


def test_calendar_window():
    rule = dict(
        state="Approved",
        starts="2026-01-02",
        expires="2026-01-03",
        contact="QA",
        reference="TEST",
    )
    assert not valid_grant(rule, True, "2026-01-01")
    assert valid_grant(rule, True, "2026-01-02")
    assert valid_grant(rule, True, "2026-01-03")
    assert not valid_grant(rule, True, "2026-01-04")
    for field in ("expires", "contact", "reference"):
        assert not valid_grant({**rule, field: " "}, True, "2026-01-02")
    assert not valid_grant(dict(rule, expires="malformed"), True)
    assert valid_grant(dict(state="Approved"), False)


def test_stored_scope(monkeypatch):
    from . import assessment

    monkeypatch.setattr(assessment, "MODE", "production")
    rule = dict(
        state="Approved",
        host="qa.example",
        scheme="https",
        port=443,
        path="/api",
        contact="QA",
        reference="TEST",
        expires="2099-12-31",
    )
    cfg = dict(rules=[rule])
    r = dict(host="qa.example", path="/api/v1", scheme="https")
    assert assessment.permitted(cfg, r)
    assert not assessment.permitted(cfg, dict(r, path="/api2"))
    for host in (
        "qa.example:0",
        "qa.example:999999",
        "@qa.example",
        "qa.example:8443",
        "qa.example/path",
        "qa.example#",
    ):
        assert not assessment.permitted(cfg, dict(r, host=host))
    for patch in (dict(reference=""), dict(state="Pending"), dict(starts="2099-01-01")):
        assert not assessment.permitted(dict(rules=[dict(rule, **patch)]), r)
    cfg["rules"].append(dict(rule, state="Excluded"))
    assert not assessment.permitted(cfg, r)
