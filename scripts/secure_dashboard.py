"""Local HTTPS using a one-session issuer and a disposable Firefox profile."""

import ipaddress
import os
import socket
import subprocess
import sys
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import ec


def issue(directory):
    now = datetime.now(timezone.utc)
    issuer = ec.generate_private_key(ec.SECP256R1())
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name(
        [x509.NameAttribute(x509.NameOID.COMMON_NAME, "SecureIT local session")]
    )
    base = (
        x509.CertificateBuilder()
        .issuer_name(name)
        .not_valid_before(now - timedelta(minutes=5))
        .not_valid_after(now + timedelta(days=1))
    )
    root = (
        base.subject_name(name)
        .serial_number(x509.random_serial_number())
        .public_key(issuer.public_key())
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), True)
        .add_extension(
            x509.NameConstraints(
                [x509.IPAddress(ipaddress.ip_network("127.0.0.1/32"))], None
            ),
            True,
        )
        .sign(issuer, hashes.SHA256())
    )
    leaf = (
        base.subject_name(
            x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "127.0.0.1")])
        )
        .serial_number(x509.random_serial_number())
        .public_key(key.public_key())
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), True)
        .add_extension(
            x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.SERVER_AUTH]), False
        )
        .add_extension(
            x509.SubjectAlternativeName(
                [x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]
            ),
            False,
        )
        .sign(issuer, hashes.SHA256())
    )
    bundle = directory / "server.pem"
    bundle.write_bytes(
        leaf.public_bytes(ser.Encoding.PEM)
        + key.private_bytes(
            ser.Encoding.PEM, ser.PrivateFormat.PKCS8, ser.NoEncryption()
        )
    )
    return bundle, root.public_bytes(ser.Encoding.PEM)


def run(check=False):
    with TemporaryDirectory(prefix="secureit-") as folder, socket.socket() as listener:
        directory = Path(folder)
        os.environ.update(SUD_HTTPS="1", SUD_ISOLATED_FIREFOX="1")
        if check:
            os.environ.update(SUDARSHANA_MODE="test", SUD_DB=str(directory / "test.db"))
        listener.bind(("127.0.0.1", 8767))
        from backend import main

        bundle, public = issue(directory)
        firefox = subprocess.check_output(
            ["node", "-p", "require('@playwright/test').firefox.executablePath()"],
            cwd="frontend",
            text=True,
        ).strip()
        profile = directory / "fixture-profile"
        subprocess.run(
            [sys.executable, "scripts/profile.py", str(profile), firefox],
            input=public,
            check=True,
        )
        server = uvicorn.Server(
            uvicorn.Config(main.app, access_log=False, ssl_certfile=str(bundle))
        )
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [listener]}, daemon=True
        )
        thread.start()
        try:
            for _ in range(200):
                if server.started or not thread.is_alive():
                    break
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError("Local HTTPS failed to start")
            bundle.unlink()
            subprocess.run(
                [
                    "node",
                    "frontend/dashboard-firefox.cjs",
                    str(profile),
                    "check" if check else "open",
                ],
                input=main.key,
                text=True,
                check=True,
            )
        finally:
            server.should_exit = True
            thread.join(10)
            main.engine.dispose()


if __name__ == "__main__":
    run("--check" in sys.argv)
