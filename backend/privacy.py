"""Redact untrusted text without changing project or event identifiers."""
import re


def redact(value: str) -> str:
    for pattern in (
        r"(?s)-----BEGIN [^-]*PRIVATE KEY-----.*?(?:-----END [^-]*PRIVATE KEY-----|$)",
        r"(?i)\b[a-z][a-z0-9+.-]*://[^/\s@]+@",
        r"(?i)\b(?:authorization|(?:set-)?cookie|password|passwd|(?:client[-_ ]?)?secret|api[-_ ]?key|(?:access[_-]?|refresh[_-]?|id[_-]?)?token|session[-_]?id|phone|email|ssn)\b['\"]?\s*[:=][^\r\n]*",
        r"(?i)\bbearer\s+[^\s]+",
        r"\b[\w.+-]+@[\w.-]+",
        r"(?<![\w-])(?!\d{4}-\d{2}-\d{2}\b)(?:\d{3}-\d{2}-\d{4}|\+?\d[\d ()-]{8,18}\d)(?![\w-])",
    ):
        value = re.sub(pattern, "[redacted]", value)
    return re.sub(r"(?i)([/\\](?:Users|home)[/\\])[^/\\\r\n]+", r"\1[redacted]", value)
