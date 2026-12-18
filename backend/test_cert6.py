from datetime import datetime, timedelta, timezone
from ipaddress import ip_address
from cryptography import x509
from cryptography.hazmat.primitives.asymmetric import ed25519
from cryptography.hazmat.primitives import hashes, serialization
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from . import cert6


def test_offline_cert(monkeypatch):
    key = ed25519.Ed25519PrivateKey.generate()
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "test.invalid")])
    at = datetime(2025, 1, 1, tzinfo=timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(3)
        .not_valid_before(at)
        .not_valid_after(at + timedelta(days=1))
        .add_extension(
            x509.SubjectAlternativeName(
                [x509.DNSName("test.invalid"), x509.IPAddress(ip_address("::1"))]
            ),
            False,
        )
        .sign(key, None)
    )
    pem = cert.public_bytes(serialization.Encoding.PEM).decode()
    for offset, result in [
        (-1, "Not yet valid"),
        (0, "Within dates"),
        (1, "Within dates"),
        (2, "Expired"),
    ]:
        assert (
            cert6.inspect_leaf(pem, at + timedelta(days=offset))["validity"] == result
        )
    monkeypatch.setattr(cert6, "engine", create_engine("sqlite://"))

    def guard(c, p):
        if p != "own":
            raise HTTPException(404)

    app = FastAPI()
    cert6.install(app, guard)
    with TestClient(app) as client:
        assert client.post("/api/other/cert6", json={"pem": pem}).status_code == 404
        data = client.post("/api/own/cert6", json={"pem": pem}).json()
        assert data["dns"] == ["test.invalid"] and data["ip"] == ["::1"]
        assert data["sha256"] == cert.fingerprint(hashes.SHA256()).hex(":")
        for bad in [
            pem + pem,
            "-----BEGIN PRIVATE KEY-----\nsecret",
            pem + "secret",
            "A" * 32001,
            "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----",
        ]:
            response = client.post("/api/own/cert6", json={"pem": bad})
            assert response.status_code == 400 and "secret" not in response.text
