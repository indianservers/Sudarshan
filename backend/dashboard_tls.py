"""Local dashboard TLS. Never install a CA or modify the OS trust store."""
import os
from pathlib import Path
from datetime import datetime, timedelta, timezone
from ipaddress import ip_address
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import ec


def settings():
    cert, key = os.getenv("SUD_TLS_CERT"), os.getenv("SUD_TLS_KEY")
    if cert or key:
        if not (cert and key):
            raise ValueError("Provide both SUD_TLS_CERT and SUD_TLS_KEY")
        return dict(ssl_certfile=cert, ssl_keyfile=key)
    folder = Path(os.getenv("LOCALAPPDATA") or Path.home()) / "Sudarshana" / "tls"
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    bundle = folder / "dashboard.pem"
    now = datetime.now(timezone.utc)
    if not bundle.exists() or x509.load_pem_x509_certificate(bundle.read_bytes()).not_valid_after_utc <= now + timedelta(days=1):
        private = ec.generate_private_key(ec.SECP256R1())
        name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "127.0.0.1")])
        certificate = (x509.CertificateBuilder().issuer_name(name).subject_name(name)
            .public_key(private.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(now - timedelta(minutes=5)).not_valid_after(now + timedelta(days=90))
            .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ip_address("127.0.0.1"))]), False)
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), True)
            .sign(private, hashes.SHA256()))
        import tempfile
        with tempfile.NamedTemporaryFile(dir=folder, delete=False) as f:
            f.write(certificate.public_bytes(ser.Encoding.PEM))
            f.write(private.private_bytes(ser.Encoding.PEM, ser.PrivateFormat.PKCS8, ser.NoEncryption()))
        os.replace(f.name, bundle)
    return dict(ssl_certfile=str(bundle))
