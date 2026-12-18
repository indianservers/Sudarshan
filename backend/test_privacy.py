from .privacy import redact
from .db import audit
from unittest.mock import Mock


def test_privacy():
    for value in [
        "https://user:fake@localhost",
        "Authorization: Basic fake",
        "Bearer fake",
        "id_token=fake",
        "-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----",
        "fake@example.org",
        "Cookie: sid=fake",
        '{"password":"fake"}',
        "+1 (212) 555 0198",
        "123-45-6789",
    ]:
        assert "[redacted]" in redact(value)
        assert "fake" not in redact(value)
    c = Mock()
    audit(c, "project", "Review fake@example.org\napi_key=fake")
    assert "fake" not in c.exec_driver_sql.call_args.args[1][-1]
    assert (
        redact("Review 2b418b07-7572-4d59-924e-55587b0efac8")
        == "Review 2b418b07-7572-4d59-924e-55587b0efac8"
    )


def test_privacy_report_and_audit_fields():
    from .reports5 import sanitized

    for scrub in (redact, sanitized):
        assert scrub("Due 2026-12-18") == "Due 2026-12-18"
        for raw in ("client_secret=fake", "session_id=fake", r"C:\Users\Test fake\file", "/home/fake/file"):
            assert "fake" not in scrub(raw)
    connection = Mock()
    audit(connection, "project", "Due 2026-12-18\nclient_secret=fake")
    params = connection.exec_driver_sql.call_args.args[1]
    assert params[1] == "project"
    assert "2026-12-18" in params[-1] and "fake" not in params[-1]
