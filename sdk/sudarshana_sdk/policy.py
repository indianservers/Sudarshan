"""Local, opt-in publication of non-secret deployment declarations."""

import hashlib
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
import time
from urllib.parse import urlsplit


def publish(project: str, site: str, settings: dict[str, str]):
    """Publish at startup and whenever the application's deployment policy changes."""
    parsed = urlsplit(site)
    if (
        parsed.scheme not in ("http", "https")
        or not parsed.hostname
        or parsed.username is not None
        or "?" in site
        or "#" in site
        or "\\" in site
    ):
        raise ValueError("Expected an HTTP(S) base URL")
    host = parsed.hostname.encode("idna").decode("ascii")
    if ":" in host:
        host = f"[{host}]"
    if parsed.port is not None and parsed.port != (
        443 if parsed.scheme == "https" else 80
    ):
        host += f":{parsed.port}"
    site = f"{parsed.scheme}://{host}{parsed.path or '/'}"
    if not settings or any(
        k not in CHOICES or v not in CHOICES[k] for k, v in settings.items()
    ):
        raise ValueError("Supply supported deployment declarations only")
    root = Path(
        os.environ.get("SUD_POLICY_DIR") or Path.home() / ".secureit" / "policies"
    )
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    key = hashlib.sha256((project + "\0" + site).encode()).hexdigest()
    with NamedTemporaryFile(mode="w", encoding="utf8", dir=root, delete=False) as f:
        json.dump(
            dict(
                project=project,
                site=site,
                settings=settings,
                published=int(time.time()),
            ),
            f,
        )
    os.replace(f.name, root / (key + ".json"))


CHOICES = {
    "https": ["HTTPS only", "HTTP redirects to HTTPS", "HTTP content served"],
    "tls": ["1.3", "1.2", "1.1", "1.0 or earlier"],
    "cert": ["Validated", "Validation failed"],
    "hsts": ["Positive max-age", "Disabled or missing"],
    "mime": ["nosniff", "Other or missing"],
    "referrer": [
        "no-referrer",
        "same-origin",
        "strict-origin",
        "strict-origin-when-cross-origin",
        "Other",
    ],
    "secure": ["Enabled", "Disabled"],
    "httpOnly": ["Enabled", "Disabled"],
    "sameSite": ["Strict", "Lax", "None", "Unspecified"],
    "origins": [
        "Disabled",
        "Exact allowlist",
        "Wildcard",
        "Reflected without validation",
    ],
    "credentials": ["Disabled", "Restricted to trusted origins", "Unrestricted"],
    "enforcement": ["Enforced header", "Report only", "Missing"],
    "scripts": ["Nonce or hash based", "Scripts blocked", "Other or missing"],
    "frames": ["None", "Self", "Explicit trusted origins", "Wildcard or missing"],
}
