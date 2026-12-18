"""Only retain a boolean for supported POST bodies. Missing means unknown."""
import json
import re
from urllib.parse import parse_qsl


def numeric_id(body, media):
    if not body:
        return False
    media = media.partition(";")[0].strip().lower()

    def visit(value, key=""):
        if isinstance(value, dict):
            return any(visit(v, k) for k, v in value.items())
        if isinstance(value, list):
            return any(visit(v, key) for v in value)
        key = key.removesuffix("[]")
        return bool(
            (re.search(r"(?:^|[_-])ids?$", key, re.I) or re.search(r"(?:Id|ID)s?$", key))
            and re.fullmatch("[0-9]+", str(value))
        )

    try:
        if media == "application/json" or media.endswith("+json"):
            return visit(json.loads(body))
        if media == "application/x-www-form-urlencoded":
            return any(visit(v, k) for k, v in parse_qsl(body, strict_parsing=True))
    except (ValueError, RecursionError):
        return None
    return None


def save_summary(c, record_id, flag):
    if flag is not None:
        c.exec_driver_sql("insert into post_summary values (?,?)", (record_id, int(flag)))
