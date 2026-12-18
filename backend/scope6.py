from datetime import date, datetime, timezone


def valid_grant(rule, production, today=None):
    """Only use approvals inside the inclusive UTC calendar window."""
    today = today or datetime.now(timezone.utc).date().isoformat()
    if rule.get("state") != "Approved":
        return False
    if production and not all(
        str(rule.get(k) or "").strip() for k in ("reference", "contact", "expires")
    ):
        return False
    try:
        start = (
            date.fromisoformat(str(rule["starts"])) if rule.get("starts") else date.min
        )
        end = (
            date.fromisoformat(str(rule["expires"]))
            if rule.get("expires")
            else date.max
        )
        return start <= date.fromisoformat(today) <= end
    except ValueError:
        return False
