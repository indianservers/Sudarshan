"""Configure peer trust only in a new temporary browser test profile."""

from ctypes import CDLL, c_void_p, c_char_p, c_int, c_uint, byref
import os, sys
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives.serialization import Encoding

profile = Path(sys.argv[1])
assert profile.name == "fixture-profile" and not profile.exists()
profile.mkdir()
cert = x509.load_pem_x509_certificate(sys.stdin.buffer.read())
constraint = cert.extensions.get_extension_for_class(x509.NameConstraints)
import ipaddress

if not (
    constraint.critical
    and constraint.value.permitted_subtrees
    in (
        [x509.IPAddress(ipaddress.ip_network("127.0.0.1/32"))],
        [x509.DNSName("localhost")],
    )
    and cert.extensions.get_extension_for_class(x509.BasicConstraints).value.ca
):
    raise ValueError("Expected a loopback-constrained CA")
data = cert.public_bytes(Encoding.DER)
n = CDLL(str(Path(sys.argv[2]).parent / "nss3.dll"))


def call(name, typ, *args):
    fn = getattr(n, name)
    fn.restype = typ
    return fn(*args)


assert call("NSS_InitReadWrite", c_int, ("sql:" + str(profile)).encode()) == 0
db = c_void_p(call("CERT_GetDefaultCertDB", c_void_p))
slot = c_void_p(call("PK11_GetInternalKeySlot", c_void_p))
if call("PK11_NeedUserInit", c_int, slot):
    assert call("PK11_InitPin", c_int, slot, None, b"") == 0
peer = c_void_p(call("CERT_DecodeCertFromPackage", c_void_p, data, len(data)))
assert (
    peer.value
    and call("PK11_ImportCert", c_int, slot, peer, 0, b"Local lab peer", 0) == 0
)
trust = (c_uint * 3)()
assert call("CERT_DecodeTrustString", c_int, byref(trust), b"C,,") == 0
assert call("CERT_ChangeCertTrust", c_int, db, peer, byref(trust)) == 0
n.CERT_DestroyCertificate(peer)
n.PK11_FreeSlot(slot)
n.NSS_Shutdown()
