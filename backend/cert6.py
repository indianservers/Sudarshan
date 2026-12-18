"""Read-only public leaf inspection, without outbound access or persistence."""

import re
from datetime import datetime, timezone

from cryptography import x509
from cryptography.exceptions import UnsupportedAlgorithm
from cryptography.hazmat.primitives import hashes
from fastapi import HTTPException, Request

from .db import engine


def inspect_leaf(pem, at):
    if (
        not isinstance(pem, str)
        or len(pem) > 32000
        or not re.fullmatch(
            r"-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END CERTIFICATE-----\s*",
            pem,
            re.ASCII,
        )
    ):
        raise ValueError("Single public certificate required")
    cert = x509.load_pem_x509_certificate(pem.encode("ascii"))
    try:
        sans = cert.extensions.get_extension_for_class(
            x509.SubjectAlternativeName
        ).value
    except x509.ExtensionNotFound:
        sans = []
    start, end = cert.not_valid_before_utc, cert.not_valid_after_utc
    return {
        "source": "Public PEM",
        "checked_at": at.isoformat(),
        "subject": cert.subject.rfc4514_string(),
        "issuer": cert.issuer.rfc4514_string(),
        "valid_from": start.isoformat(),
        "valid_until": end.isoformat(),
        "validity": (
            "Expired" if at > end else "Not yet valid" if at < start else "Within dates"
        ),
        "sha256": cert.fingerprint(hashes.SHA256()).hex(":"),
        "dns": [n.value for n in sans if isinstance(n, x509.DNSName)],
        "ip": [str(n.value) for n in sans if isinstance(n, x509.IPAddress)],
    }


def install(app, project):
    @app.post("/api/{p}/cert6")
    async def certificate(p: str, request: Request):
        with engine.connect() as c:
            project(c, p)
        try:
            body = await request.json()
            if not isinstance(body, dict) or set(body) != {"pem"}:
                raise ValueError()
            return inspect_leaf(body["pem"], datetime.now(timezone.utc))
        except (
            TypeError,
            ValueError,
            OverflowError,
            RecursionError,
            UnsupportedAlgorithm,
            x509.DuplicateExtension,
            x509.UnsupportedGeneralNameType,
            x509.InvalidVersion,
        ):
            raise HTTPException(
                400, "Supply one supported public PEM certificate"
            ) from None
