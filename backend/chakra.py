"""Chakra's offline record evaluator and Drishti's non-fetching HTML index."""

import re
import json
from html.parser import HTMLParser
from urllib.parse import urljoin, parse_qsl

RULES = []


def rule(
    code,
    title,
    category,
    condition,
    advice,
    severity="Low",
    mapping="A05",
    confidence="Medium confidence",
):
    RULES.append(
        dict(
            id=code,
            version="1.0",
            name=title,
            category=category,
            description=condition,
            severity=severity,
            confidence=confidence,
            remediation=advice,
            owasp=mapping + ":2021",
            reference="https://owasp.org/Top10/2021/",
            protocols=["http", "https"],
            authorization="Project-authorized record",
            evidence="Redacted condition and source record",
            constraints="Offline, maximum 64 KiB text",
        )
    )


rule(
    "H01",
    "Content security policy",
    "Headers",
    "HTML policy missing or report-only.",
    "Review resource origins and test a restrictive policy in report-only mode before enforcement.",
)
rule(
    "H02",
    "Framing policy",
    "Headers",
    "HTML lacks a frame-ancestors directive or recognized frame option.",
    "Set frame-ancestors to intended embedding origins or 'none'.",
)
rule(
    "H03",
    "MIME sniffing protection",
    "Headers",
    "No nosniff directive observed.",
    "Serve correct media types and enable X-Content-Type-Options nosniff.",
)
rule(
    "H04",
    "Referrer disclosure policy",
    "Headers",
    "No explicit referrer policy observed.",
    "Choose a browser referrer policy compatible with the application.",
    "Informational",
)
rule(
    "H05",
    "Browser permissions policy",
    "Headers",
    "No explicit browser feature policy observed.",
    "Review required capabilities and disable unused sensitive features.",
    "Informational",
)
rule(
    "H06",
    "Transport policy",
    "Headers",
    "HTTPS domain lacks positive HSTS lifetime.",
    "Verify HTTPS support before enabling HSTS across applicable domains.",
    "Low",
    "A02",
)
rule(
    "C01",
    "Secure cookie transport",
    "Cookies",
    "A cookie lacks the Secure flag.",
    "Set Secure for HTTPS cookies and verify all relevant endpoints use TLS.",
    "Medium",
    "A02",
)
rule(
    "C02",
    "Script access to cookies",
    "Cookies",
    "A cookie lacks HttpOnly.",
    "Set HttpOnly on cookies that scripts need not access.",
    "Low",
    "A07",
    "Requires review",
)
rule(
    "C03",
    "Cross-site cookie policy",
    "Cookies",
    "SameSite unspecified, invalid or None without Secure.",
    "Specify appropriate SameSite behavior and pair None with Secure.",
    "Low",
    "A07",
)
rule(
    "C04",
    "Cookie scope",
    "Cookies",
    "Explicit domain or root path requires review.",
    "Minimize Domain and Path to the intended delivery scope.",
    "Informational",
    "A07",
    "Requires review",
)
rule(
    "C05",
    "Cookie persistence",
    "Cookies",
    "Explicit expiration or max-age present.",
    "Confirm lifetime matches the session policy and revocation model.",
    "Informational",
    "A07",
    "Requires review",
)
rule(
    "D01",
    "Detailed exception output",
    "Exposure",
    "Framework error details appear in response.",
    "Return generic client errors and log technical details in restricted server logs.",
    "Medium",
)
rule(
    "D02",
    "Software version disclosure",
    "Exposure",
    "Server metadata includes a version.",
    "Remove unnecessary version banners at application and proxy layers.",
    "Informational",
)
rule(
    "D03",
    "Sensitive JSON field names",
    "Exposure",
    "A potentially sensitive response field name appears.",
    "Review the response schema and exclude confidential fields by default.",
    "Medium",
    "A01",
    "Requires review",
)
rule(
    "D04",
    "Debug output",
    "Exposure",
    "Debug mode appears in output.",
    "Disable verbose debug output outside isolated development.",
    "Low",
)
rule(
    "P01",
    "Personalized response caching",
    "Configuration",
    "Cookie-setting or sensitive response allows shared caching.",
    "Review personalized content and apply private or no-store where required.",
    "Medium",
    "A05",
    "Requires review",
)
rule(
    "P02",
    "Cross-origin access",
    "Configuration",
    "Wildcard cross-origin response policy.",
    "Confirm public access is intended. Review origins and credential settings.",
    "Low",
    "A05",
    "Requires review",
)
rule(
    "P03",
    "Redirect destination",
    "Configuration",
    "Redirect points outside the local path set.",
    "Verify the destination against the owner-approved redirect list.",
    "Informational",
    "A01",
    "Requires review",
)
rule(
    "B01",
    "Resource transport",
    "Content",
    "HTML references a cleartext resource.",
    "Replace cleartext asset references with verified HTTPS URLs.",
    "Low",
    "A02",
)
rule(
    "B02",
    "Sensitive HTML metadata",
    "Content",
    "Metadata names suggest embedded private settings.",
    "Remove private configuration from client-rendered markup.",
    "Medium",
    "A05",
    "Requires review",
)
rule(
    "A01",
    "JSON response validity",
    "API",
    "Declared JSON body could not be parsed.",
    "Return valid JSON with a matching Content-Type.",
)
rule(
    "A02",
    "Product response contract",
    "API",
    "Lab product payload diverges from the expected field types.",
    "Match the documented product and stock types.",
    "Low",
    "A04",
)
rule(
    "A03",
    "Anonymous fixture policy",
    "Authentication",
    "The synthetic account endpoint must deny anonymous access.",
    "Require authenticated access and verify anonymous denials.",
    "Medium",
    "A07",
)
rule(
    "A04",
    "Deprecated operation",
    "API",
    "Deprecation or sunset metadata observed.",
    "Review the migration plan and supported API versions.",
    "Informational",
    "A06",
)


def path_only(base, ref):
    if (
        not ref
        or len(ref) > 1024
        or ref.startswith("//")
        or any(c in ref for c in "\\%\r\n\t")
    ):
        return None
    path = ref.split("?", 1)[0].split("#", 1)[0]
    if (
        not re.fullmatch(r"[a-zA-Z0-9_./-]{1,240}", path)
        or ".." in path
        or "//" in path
    ):
        return None
    out = urljoin(base, path)
    if re.fullmatch(r"/[a-zA-Z0-9_./-]{0,239}", out):
        return out


class Index(HTMLParser):
    def __init__(self, base):
        super().__init__()
        self.base = base
        self.links = set()
        self.forms = set()
        self.parameters = set()
        self.clear = self.private = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        ref = attrs.get("src") or attrs.get("href") or ""
        if tag in (
            "img",
            "script",
            "iframe",
            "link",
            "audio",
            "video",
        ) and ref.lower().startswith("http://"):
            self.clear = True
        name = attrs.get("name") or ""
        if tag == "meta" and re.search(r"secret|password|token|api.key", name, re.I):
            self.private = True
        if tag in ("input", "select", "textarea") and re.fullmatch(
            r"[A-Za-z_][\w-]{0,40}", name
        ):
            self.parameters.add(name)
        if tag == "form" and len(self.forms) < 64:
            action = path_only(self.base, attrs.get("action") or self.base)
            if action:
                self.forms.add(
                    (
                        "POST "
                        if (attrs.get("method") or "").lower() == "post"
                        else "GET "
                    )
                    + action
                )
        if tag in ("a", "link", "script", "img") and len(self.links) < 128:
            path = path_only(self.base, ref)
            if path:
                self.links.add(path)
                for k, _ in parse_qsl(ref.partition("?")[2][:512]):
                    if re.fullmatch(r"[A-Za-z_][\w-]{0,40}", k):
                        self.parameters.add(k)


def parse(record):
    index = Index(record["path"])
    if record["mime"].startswith("text/html"):
        try:
            index.feed((record.get("body") or "")[:65536])
            index.close()
        except (AssertionError, ValueError):
            pass
    return index


def discover(record):
    idx = parse(record)
    return dict(
        links=sorted(idx.links),
        forms=sorted(idx.forms),
        parameters=sorted(idx.parameters)[:64],
    )


def analyze(record, rules=None):
    headers = record.get("headers")
    h = {k.lower(): str(v).strip().lower() for k, v in (headers or {}).items()}
    html = record["mime"].startswith("text/html")
    body = record.get("body") or ""
    short = len(body) <= 65536
    body = body[:65536]
    isjson = "json" in record["mime"] and bool(body)
    data = None
    invalid = False
    if isjson and short:
        try:
            data = json.loads(body)
        except (ValueError, RecursionError):
            invalid = True
    idx = parse(record)
    raw = headers or {}
    cookie = next((v for k, v in raw.items() if k.lower() == "set-cookie"), [])
    flags = [
        {
            k.strip().partition("=")[0].lower(): k.strip().partition("=")[2].lower()
            for k in c.split(";")[1:]
        }
        for c in ([cookie] if isinstance(cookie, str) else cookie)
    ]
    private = bool(
        isjson
        and re.search(
            r'"(?:password|secret|api[_-]?key|access_token|private_key)"\s*:',
            body,
            re.I,
        )
    )
    entries = {}

    def result(
        code, condition, evidence, applies=True, needs_headers=True, needs_body=False
    ):
        if not applies:
            entries[code] = ("N/A", "Outside rule applicability")
        elif needs_headers and headers is None:
            entries[code] = ("Partial", "Response headers unavailable")
        elif needs_body and (not short or not body):
            entries[code] = ("Partial", "Full body unavailable")
        else:
            entries[code] = (
                ("Observed", evidence)
                if condition
                else ("Passed", "Condition absent in recorded sample")
            )

    csp = h.get("content-security-policy", "")
    result("H01", not csp, "Enforced CSP header absent", html)
    result(
        "H02",
        not re.search(r"(?:^|;)\s*frame-ancestors\s+", csp)
        and h.get("x-frame-options") not in ("deny", "sameorigin"),
        "No recognized framing directive",
        html,
    )
    result(
        "H03",
        h.get("x-content-type-options") != "nosniff",
        "Expected nosniff directive missing",
    )
    result("H04", not h.get("referrer-policy"), "Referrer policy header absent", html)
    result(
        "H05", not h.get("permissions-policy"), "Permissions policy header absent", html
    )
    result(
        "H06",
        not re.search(
            r"(?:^|;)\s*max-age\s*=\s*0*[1-9]\d*(?:\s*;|$)",
            h.get("strict-transport-security", ""),
        ),
        "Positive HSTS lifetime not recorded",
        record.get("scheme") == "https"
        and bool(re.search(r"[a-z]", record["host"], re.I))
        and not record["host"].startswith(("localhost", "[")),
    )
    for code, key, check in [
        ("C01", "Secure missing", lambda a: "secure" not in a),
        ("C02", "HttpOnly missing", lambda a: "httponly" not in a),
        (
            "C03",
            "SameSite needs review",
            lambda a: a.get("samesite") not in ("lax", "strict")
            and not (a.get("samesite") == "none" and "secure" in a),
        ),
        ("C04", "Domain or root path", lambda a: "domain" in a or a.get("path") == "/"),
        ("C05", "Explicit lifetime", lambda a: "expires" in a or "max-age" in a),
    ]:
        n = sum(check(a) for a in flags)
        result(
            code,
            n,
            f"{key} on {n} cookie(s). Values omitted.",
            headers is None or bool(flags),
        )
    result(
        "D01",
        re.search(
            r"Traceback \(most recent call last\)|stack trace:| at [\w.]+\([\w.]+:\d+\)",
            body,
            re.I,
        ),
        "Exception signature present. Details omitted.",
        True,
        False,
        True,
    )
    result(
        "D02",
        re.search(
            r"[/ ]\d+\.\d+", h.get("server", "") + " " + h.get("x-powered-by", "")
        ),
        "Version pattern in server metadata",
    )
    result(
        "D03",
        private,
        "Sensitive field label matched. Contents omitted.",
        isjson,
        False,
        True,
    )
    result(
        "D04",
        re.search(r'\bdebug"?\s*[:=]\s*true', body, re.I),
        "Debug flag appears enabled",
        True,
        False,
        True,
    )
    cache = h.get("cache-control", "")
    result(
        "P01",
        re.search(r"\bpublic\b|s-maxage=", cache)
        and not re.search(r"private|no-store", cache),
        "Shared cache directive on potentially personal response",
        headers is None or bool(flags) or private,
    )
    result(
        "P02", h.get("access-control-allow-origin") == "*", "Origin wildcard present"
    )
    result(
        "P03",
        not path_only(record["path"], h.get("location")),
        "Redirect destination requires manual review",
        record["status"] in [301, 302, 303, 307, 308],
    )
    result("B01", idx.clear, "Cleartext resource URL in markup", html, False, True)
    result(
        "B02", idx.private, "Sensitive metadata name. Value omitted.", html, False, True
    )
    result("A01", invalid, "JSON decoding failed", isjson, False, True)
    fixture = record.get("fixture") is True
    result(
        "A02",
        not (
            isinstance(data, dict)
            and isinstance(data.get("product"), str)
            and type(data.get("stock")) is int
        ),
        "Expected product string and integer stock",
        fixture and record["path"] in ["/api/products", "/api/legacy"],
        False,
        True,
    )
    result(
        "A03",
        record["status"] not in (401, 403),
        "Expected anonymous denial",
        fixture and record["path"] == "/auth",
        False,
    )
    result(
        "A04", "deprecation" in h or "sunset" in h, "Lifecycle metadata present", isjson
    )
    out = []
    for r in RULES if rules is None else rules:
        if not r.get("enabled", True):
            continue
        code = r["id"]
        if r.get("header"):
            key = r["header"].lower()
            expected = r.get("expected")
            result(
                code,
                key not in h or (bool(expected) and h[key] != expected.lower()),
                "Configured header requirement unmet",
            )
        state, evidence = entries.get(code, ("Manual", "No executable condition"))
        out.append(dict(rule=code, state=state, evidence=evidence))
    return out


BASE = {
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'",
    "Permissions-Policy": "camera=()",
    "Referrer-Policy": "no-referrer",
}


def fixture(path, body, extra=None, mime="text/html", status=200, base=True):
    return dict(
        host="127.0.0.1:8877",
        scheme="http",
        method="GET",
        path=path,
        status=status,
        mime=mime,
        headers={**(BASE if base else {}), **(extra or {})},
        body=body,
        fixture=True,
    )


FIXTURES = {
    x["path"]: x
    for x in [
        fixture(
            "/",
            '<a href="/catalog">Catalog</a><a href="/account">Account</a><a href="/help">Help</a><script src="/assets/site.js"></script>',
        ),
        fixture(
            "/catalog",
            '<a href="/api/products?page=1">Products</a><a href="/api/legacy">Legacy</a><form method="post" action="/account"><input name="quantity"></form>',
        ),
        fixture(
            "/account",
            '<a href="/auth">Account policy</a><meta name="api-key" content="fictional">',
            {
                "Set-Cookie": "example=synthetic; Path=/",
                "Cache-Control": "public",
                "Server": "Synthetic/1.0",
            },
            base=False,
        ),
        fixture(
            "/api/products",
            '{"product":"Orbit","stock":24}',
            {
                "Set-Cookie": "synthetic=fictional; Secure; HttpOnly; SameSite=Lax; Path=/api",
                "Cache-Control": "no-store",
            },
            "application/json",
        ),
        fixture(
            "/api/legacy",
            '{"stock":"unknown","debug":true,"secret":"fictional"}',
            {"Access-Control-Allow-Origin": "*", "Deprecation": "@1"},
            "application/json",
        ),
        fixture(
            "/help",
            '<img src="http://assets.invalid/illustration"><a href="/error">Support</a><a href="/redirect">Home</a>',
        ),
        fixture(
            "/error",
            "Traceback (most recent call last): fictional fixture",
            mime="text/plain",
            status=500,
        ),
        fixture("/redirect", "Redirect", {"Location": "/"}, "text/plain", 302),
        fixture("/auth", "Unauthorized", mime="text/plain", status=401),
        fixture(
            "/assets/site.js",
            "const example = {debug:true};",
            mime="application/javascript",
        ),
    ]
}
