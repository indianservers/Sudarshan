"""Generate ephemeral credentials only for the loopback browser regression."""

import datetime, ipaddress, json, os
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization as fmt
from cryptography.hazmat.primitives.asymmetric import ec


def fixture():
    dns = os.getenv("LOCAL_TLS_TEST") == "localhost"
    issuer = x509.Name(
        [x509.NameAttribute(x509.NameOID.COMMON_NAME, "Test loopback CA")]
    )
    root, leaf = [ec.generate_private_key(ec.SECP256R1()) for _ in range(2)]
    now = datetime.datetime.now(datetime.timezone.utc)

    def make(key, name, ca):
        return (
            x509.CertificateBuilder()
            .issuer_name(issuer)
            .subject_name(name)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(minutes=1))
            .not_valid_after(now + datetime.timedelta(hours=1))
            .add_extension(
                x509.BasicConstraints(ca=ca, path_length=0 if ca else None), True
            )
        )

    ca = (
        make(root, issuer, True)
        .add_extension(
            x509.NameConstraints(
                (
                    [x509.DNSName("localhost")]
                    if dns
                    else [x509.IPAddress(ipaddress.ip_network("127.0.0.1/32"))]
                ),
                None if dns else [x509.DNSName("")],
            ),
            True,
        )
        .sign(root, hashes.SHA256())
    )
    cert = (
        make(
            leaf,
            x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "Local fixture")]),
            False,
        )
        .add_extension(
            x509.SubjectAlternativeName(
                [x509.DNSName("localhost")]
                if dns
                else [x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]
            ),
            False,
        )
        .sign(root, hashes.SHA256())
    )
    return dict(
        ca=ca.public_bytes(fmt.Encoding.PEM).decode(),
        cert=cert.public_bytes(fmt.Encoding.PEM).decode(),
        key=leaf.private_bytes(
            fmt.Encoding.PEM, fmt.PrivateFormat.PKCS8, fmt.NoEncryption()
        ).decode(),
    )


if __name__ == "__main__":
    print(json.dumps(fixture()))
