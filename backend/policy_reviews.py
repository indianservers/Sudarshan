"""Offline comparison of declared deployment settings to a versioned baseline."""

import json, hashlib, os
from pathlib import Path
from fastapi import HTTPException
from collections import Counter
from fastapi import Query
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator
from .assessment import require
from .db import engine, rows, now, uid, audit


# Preferred values appear first. Other acceptable alternatives are separated by |.
def control(group, label, expected, alternatives, priority, action):
    return dict(
        group=group,
        label=label,
        expected=expected.split("|"),
        options=expected.split("|") + alternatives.split("|"),
        priority=priority,
        action=action,
    )


controls = {
    "https": control(
        "HTTPS",
        "Transport",
        "HTTPS only|HTTP redirects to HTTPS",
        "HTTP content served",
        "High",
        "Serve content exclusively over HTTPS. Update internal links and verify redirect behavior in staging.",
    ),
    "tls": control(
        "HTTPS",
        "Minimum TLS version",
        "1.3|1.2",
        "1.1|1.0 or earlier",
        "High",
        "Set the minimum version to TLS 1.2 at each termination point. Prefer 1.3 and validate client compatibility.",
    ),
    "cert": control(
        "HTTPS",
        "Certificate chain, hostname and dates",
        "Validated",
        "Validation failed",
        "High",
        "Install the matching certificate and intermediate chain. Automate renewal and confirm trust with a standard browser.",
    ),
    "hsts": control(
        "Security headers",
        "Strict-Transport-Security",
        "Positive max-age",
        "Disabled or missing",
        "Medium",
        "After confirming HTTPS readiness, stage a short positive max-age over HTTPS. Review all subdomains before extending coverage.",
    ),
    "mime": control(
        "Security headers",
        "X-Content-Type-Options",
        "nosniff",
        "Other or missing",
        "Medium",
        "Set correct Content-Type values and enable nosniff. Verify stylesheets and scripts load.",
    ),
    "referrer": control(
        "Security headers",
        "Effective Referrer-Policy",
        "no-referrer|same-origin|strict-origin|strict-origin-when-cross-origin",
        "Other",
        "Review",
        "Choose a policy that limits cross-origin disclosure. Check outbound links and analytics in staging.",
    ),
    "secure": control(
        "Cookies",
        "Session cookie Secure",
        "Enabled",
        "Disabled",
        "High",
        "Use HTTPS and mark session cookies Secure on creation and renewal. Verify browser cookie attributes.",
    ),
    "httpOnly": control(
        "Cookies",
        "Session cookie HttpOnly",
        "Enabled",
        "Disabled",
        "High",
        "Keep session identifiers out of client scripts. Set HttpOnly and verify the sign-in flow.",
    ),
    "sameSite": control(
        "Cookies",
        "Session cookie SameSite",
        "Strict|Lax",
        "None|Unspecified",
        "Review",
        "Prefer an explicit Lax or Strict policy. For necessary cross-site flows document the exception, require Secure and verify CSRF protections.",
    ),
    "origins": control(
        "CORS",
        "Origin policy",
        "Disabled|Exact allowlist",
        "Wildcard|Reflected without validation",
        "Review",
        "Restrict private resources to approved origins. Document any intentionally public data. Verify cache behavior with Vary: Origin for dynamic responses.",
    ),
    "credentials": control(
        "CORS",
        "Cross-origin credentials",
        "Disabled|Restricted to trusted origins",
        "Unrestricted",
        "High",
        "Disable credential sharing unless required. Use an exact trusted origin and review credentialed browser flows.",
    ),
    "enforcement": control(
        "CSP",
        "Policy delivery",
        "Enforced header",
        "Report only|Missing",
        "Medium",
        "Trial a policy with Content-Security-Policy-Report-Only. Resolve legitimate resource issues and deploy an enforcing header.",
    ),
    "scripts": control(
        "CSP",
        "Script policy",
        "Nonce or hash based|Scripts blocked",
        "Other or missing",
        "Review",
        "Prefer a fresh unpredictable nonce per response or static script hashes. Review inline code and remove unnecessary exceptions.",
    ),
    "frames": control(
        "CSP",
        "frame-ancestors",
        "None|Self|Explicit trusted origins",
        "Wildcard or missing",
        "Medium",
        "Set frame-ancestors in the enforced header to 'none' or approved embedding origins. Verify legitimate embedding.",
    ),
}


class Site(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    site: HttpUrl

    @field_validator("site")
    @classmethod
    def validate_site(cls, url):
        if (
            url.username
            or url.password
            or url.query is not None
            or url.fragment is not None
            or url.port == 0
        ):
            raise ValueError(
                "Use an HTTP(S) deployment base URL without credentials, query or fragment"
            )
        return url


class Review(Site):
    title: str = Field(min_length=1, max_length=80, pattern=r"^[\w .()-]+$")
    settings: dict[str, str] = Field(min_length=1, max_length=len(controls))


def compare(settings):
    require(settings.keys() <= controls.keys())
    results = []
    for key, rule in controls.items():
        value = settings.get(key)
        require(value is None or value in rule["options"])
        action = rule["action"]
        status = (
            "Unknown"
            if value is None
            else "Meets baseline" if value in rule["expected"] else "Review"
        )
        if (
            key in ("scripts", "frames")
            and status == "Meets baseline"
            and settings.get("enforcement") != "Enforced header"
        ):
            status = "Review"
            action = (
                "Confirm CSP enforcement before relying on this directive. " + action
            )
        if (
            key == "credentials"
            and value == "Restricted to trusted origins"
            and settings.get("origins") != "Exact allowlist"
        ):
            status = "Review"
            action = (
                "Confirm the exact origin allowlist before enabling credentials. "
                + action
            )
        results.append(
            dict(
                key=key,
                group=rule["group"],
                label=rule["label"],
                actual=value or "Unknown",
                expected=rule["expected"],
                status=status,
                priority=rule["priority"] if status == "Review" else "—",
                action=action,
            )
        )
    return dict(
        baseline=1,
        method="Declared configuration only. No live verification. Check dependencies between CSP enforcement and directives, and between CORS credentials and origins.",
        counts=Counter(r["status"] for r in results),
        results=results,
    )


def install(app, project, changed):
    base = "/api/{p}/reports5/policy"

    def access(c, p):
        require(not project(c, p).get("archived"), 403)

    @app.get(base)
    def history(
        p: str, site: str | None = None, offset: int = Query(0, ge=0, le=2147483647)
    ):
        with engine.connect() as c:
            access(c, p)
            sites = rows(
                c,
                """select site,count(*) as total,max(created) as latest
                from policy_reviews where p=? group by site order by latest desc,site""",
                p,
            )
            clause = "" if site is None else " and site is ?"
            args = [] if site is None else [site or None]
            records = rows(
                c,
                "select id,title,created,site from policy_reviews where p=?"
                + clause
                + " order by created desc,rowid desc limit 21 offset ?",
                p,
                *args,
                offset,
            )
            return dict(
                controls=controls,
                sites=sites,
                records=records[:20],
                more=len(records) > 20,
            )

    @app.get(base + "/{record}")
    def detail(p: str, record: str):
        with engine.connect() as c:
            access(c, p)
            data = c.exec_driver_sql(
                "select data from policy_reviews where p=? and id=?", (p, record)
            ).scalar()
            require(data, 404)
            return json.loads(data)

    @app.post(base + "/published")
    def published(p: str, body: Site):
        with engine.connect() as c:
            access(c, p)
        site = str(body.site)
        root = Path(
            os.environ.get("SUD_POLICY_DIR") or Path.home() / ".secureit" / "policies"
        )
        key = hashlib.sha256((p + "\0" + site).encode()).hexdigest()
        source = root / (key + ".json")
        try:
            if source.is_symlink() or not source.is_file():
                raise ValueError()
            with source.open("rb") as stream:
                raw = stream.read(16385)
            if len(raw) > 16384:
                raise ValueError()
            doc = json.loads(raw)
            if (
                doc["project"] != p
                or doc["site"] != site
                or type(doc["published"]) is not int
                or not 0 <= now() - doc["published"] <= 86400
            ):
                raise ValueError()
            review = Review(site=site, title="App policy", settings=doc["settings"])
        except (ValueError, KeyError, TypeError, OSError, RecursionError):
            raise HTTPException(422, "No current app declaration") from None
        return persist(p, review, doc["published"])

    @app.post(base)
    def save_review(p: str, body: Review):
        return persist(p, body)

    @app.post(base + "/url")
    def address_review(p: str, body: Site):
        return persist(p, body)

    @app.post(base + "/capture")
    def recorded_response(p: str, body: Site):
        return persist(p, body, capture=True)

    def persist(p, body: Site, published_at=None, capture=False):
        declared = isinstance(body, Review)
        report = dict(
            compare(body.settings if declared else {}),
            site=str(body.site),
            project=p,
            title=body.title if declared else "URL only",
            created=now(),
            id=uid(),
        )
        if not declared and not capture:
            url = body.site
            observation = (
                "HTTPS requested. Certificate trust, negotiated TLS and HTTP redirects are unverified."
                if url.scheme == "https"
                else "HTTP requested. Use the canonical HTTPS address when available. Redirect behavior and content delivery are unverified."
            )
            report["source"] = "url"
            report["method"] = (
                f"URL only | {url.host} | port {url.port}. {observation} No connection was made. All 14 controls remain unknown. Guidance is conditional."
            )
            reasons = {
                "https": "The URL does not establish how the server handles HTTP.",
                "tls": "The configured minimum protocol is not encoded in a URL.",
                "cert": "No server certificate or trust decision is available.",
                "hsts": "No Strict-Transport-Security header is available.",
                "mime": "No X-Content-Type-Options header is available.",
                "referrer": "The effective referrer policy depends on response and document settings.",
                "secure": "The URL scheme does not identify the session cookie Secure flag.",
                "httpOnly": "No session cookie attributes are available.",
                "sameSite": "No SameSite declaration is available.",
                "origins": "The URL does not declare the allowed origins.",
                "credentials": "No cross-origin credential policy is available.",
                "enforcement": "The URL does not distinguish enforced and report-only policies.",
                "scripts": "No effective script policy is available.",
                "frames": "No enforced frame-ancestors directive is available.",
            }
            for item in report["results"]:
                item["action"] = (
                    reasons[item["key"]] + " Guidance if needed - " + item["action"]
                )
        if published_at is not None:
            report["published"] = published_at
            report["method"] = (
                "Local app declaration published at UTC epoch "
                + str(published_at)
                + ". "
                + report["method"]
            )
        with engine.begin() as c:
            c.exec_driver_sql("begin immediate")
            access(c, p)
            if capture:
                from .capture_report import attach_capture

                attach_capture(c, project(c, p), report)
            prior = c.exec_driver_sql(
                "select data from policy_reviews where p=? and site=? and id not like 'browser-%' and id not like 'timing-%' order by created desc,rowid desc limit 1",
                (p, report["site"]),
            ).scalar()
            if prior and json.loads(prior).get("source") == report.get("source"):
                previous = json.loads(prior)
                report["previous"] = dict(
                    id=previous["id"], created=previous["created"]
                )
                old = {item["key"]: item for item in previous["results"]}
                for item in report["results"]:
                    before = old.get(item["key"])
                    if before and (before["actual"], before["status"]) != (
                        item["actual"],
                        item["status"],
                    ):
                        item["before"] = dict(
                            actual=before["actual"], status=before["status"]
                        )
            c.exec_driver_sql(
                "insert into policy_reviews(id,p,created,title,data,site) values(?,?,?,?,?,?)",
                (
                    report["id"],
                    p,
                    report["created"],
                    report["title"],
                    json.dumps(report),
                    report["site"],
                ),
            )
            audit(c, p, "Saved configuration review " + report["id"])
        changed(p)
        return report
