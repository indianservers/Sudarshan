from .intake import xss_controls


def test_xss_controls():
    assert len(xss_controls({})) == 2
    headers = {"x-content-type-options": "NoSniff", "content-security-policy": "default-src 'self'"}
    assert xss_controls(headers) == []
    headers["content-security-policy"] = "frame-ancestors 'none'"
    assert xss_controls(headers) == ["No script-src or default-src"]
    headers["content-security-policy"] = "script-src * 'unsafe-eval' 'nonce-private'; script-src-attr 'unsafe-inline'"
    notes = xss_controls(headers)
    assert len(notes) == 3 and "private" not in str(notes)
