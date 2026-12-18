"""Two fixed-origin HTTPS fixture servers. No forwarding or capture of client input."""

import asyncio, datetime, ipaddress, tempfile, socket, ssl
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import HTTPException
from .db import engine, insert, now, audit
import uvicorn
from fastapi import FastAPI, Request, Response

sites = {
    8878: ("Orbit Store", "/catalog", '{"product":"Orbit","stock":24}'),
    8879: ("Nimbus Weather", "/forecast", '{"city":"Atlas","temperature":27}'),
}


class LoopbackTLS:
    def __init__(self, hostname):
        if hostname not in ("localhost", "127.0.0.1"):
            raise ValueError("Loopback only")
        dns = hostname == "localhost"
        key = ec.generate_private_key(ec.SECP256R1())
        subject = x509.Name(
            [x509.NameAttribute(x509.NameOID.COMMON_NAME, "SUDARSHANA local fixtures")]
        )
        t = datetime.datetime.now(datetime.timezone.utc)
        signer = ec.generate_private_key(ec.SECP256R1())
        issuer = x509.Name(
            [
                x509.NameAttribute(
                    x509.NameOID.COMMON_NAME, "SUDARSHANA temporary loopback lab"
                )
            ]
        )
        ca = (
            x509.CertificateBuilder()
            .subject_name(issuer)
            .issuer_name(issuer)
            .public_key(signer.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(t - datetime.timedelta(minutes=1))
            .not_valid_after(t + datetime.timedelta(hours=24))
            .add_extension(
                x509.SubjectKeyIdentifier.from_public_key(signer.public_key()), False
            )
            .add_extension(x509.BasicConstraints(ca=True, path_length=0), True)
            .add_extension(
                x509.NameConstraints(
                    permitted_subtrees=(
                        [x509.DNSName("localhost")]
                        if dns
                        else [x509.IPAddress(ipaddress.ip_network("127.0.0.1/32"))]
                    ),
                    excluded_subtrees=(
                        [
                            x509.IPAddress(ipaddress.ip_network("0.0.0.0/0")),
                            x509.IPAddress(ipaddress.ip_network("::/0")),
                        ]
                        if dns
                        else [
                            x509.DNSName(""),
                            x509.IPAddress(ipaddress.ip_network("::/0")),
                        ]
                    ),
                ),
                True,
            )
            .add_extension(
                x509.KeyUsage(
                    False, False, False, False, False, True, True, False, False
                ),
                True,
            )
            .sign(signer, hashes.SHA256())
        )
        self.anchor = ca.public_bytes(serialization.Encoding.PEM).decode()
        self.cert = (
            x509.CertificateBuilder()
            .subject_name(subject)
            .issuer_name(issuer)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(t - datetime.timedelta(minutes=1))
            .not_valid_after(t + datetime.timedelta(hours=24))
            .add_extension(
                x509.AuthorityKeyIdentifier.from_issuer_public_key(signer.public_key()),
                False,
            )
            .add_extension(
                x509.SubjectKeyIdentifier.from_public_key(key.public_key()), False
            )
            .add_extension(
                x509.BasicConstraints(ca=False, path_length=None), critical=True
            )
            .add_extension(
                x509.SubjectAlternativeName(
                    [x509.DNSName("localhost")]
                    if dns
                    else [x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]
                ),
                critical=False,
            )
            .add_extension(
                x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.SERVER_AUTH]),
                critical=False,
            )
            .sign(signer, hashes.SHA256())
        )
        del signer
        self.pem = self.cert.public_bytes(serialization.Encoding.PEM).decode()
        self.ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        with tempfile.TemporaryDirectory() as td:
            f = Path(td) / "server.pem"
            f.write_bytes(
                key.private_bytes(
                    serialization.Encoding.PEM,
                    serialization.PrivateFormat.PKCS8,
                    serialization.NoEncryption(),
                )
                + self.pem.encode()
            )
            self.ctx.load_cert_chain(f)


class Sites(LoopbackTLS):
    def __init__(self, check, changed):
        super().__init__("127.0.0.1")
        self.check = check
        self.changed = changed
        self.owner = None
        self.servers = []
        self.lock = asyncio.Lock()

    def info(self, p):
        return dict(
            active=p == self.owner,
            certificate=self.anchor,
            leaf=self.pem,
            expires=self.cert.not_valid_after_utc,
            fingerprint=x509.load_pem_x509_certificate(self.anchor.encode())
            .fingerprint(hashes.SHA256())
            .hex(),
        )

    def app(self, p, port):
        app = FastAPI(openapi_url=None)
        title, path, data = sites[port]

        @app.get("/")
        @app.get(path)
        async def sample(req: Request):
            if (
                self.owner != p
                or req.headers.get("host") != f"127.0.0.1:{port}"
                or req.url.query
            ):
                raise HTTPException(403)
            url = req.url.path
            body, mime = (
                (data, "application/json")
                if url == path
                else (
                    f'<!doctype html><title>{title}</title><body style="font:20px system-ui;margin:12%;background:#102344;color:white"><small>SUDARSHANA / HTTPS LAB</small><h1>{title}</h1><p>{data}</p><a style="color:#86dfff" href="{path}">View {path} JSON</a>',
                    "text/html",
                )
            )
            self.check(p, url, "https", port)
            with engine.begin() as c:
                c.exec_driver_sql(
                    "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        record := insert(
                            c,
                            p,
                            now(),
                            f"127.0.0.1:{port}",
                            url,
                            "GET",
                            200,
                            0,
                            len(body),
                            mime,
                            body,
                            scheme="https",
                        )
                    ),
                )
            self.changed(p)
            return Response(
                body,
                media_type=mime,
                headers={
                    "X-Lab-Record": record[0],
                    "Cache-Control": "no-store",
                    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
                },
            )

        return app

    async def start(self, p):
        async with self.lock:
            if self.owner:
                raise HTTPException(409)
            for port in sites:
                self.check(p, "/", "https", port)
            sockets = []
            try:
                for port in sites:
                    sock = socket.socket()
                    sockets.append(sock)
                    sock.bind(("127.0.0.1", port))
                for port, sock in zip(sites, sockets):
                    cfg = uvicorn.Config(
                        self.app(p, port),
                        access_log=False,
                        lifespan="off",
                        timeout_keep_alive=2,
                    )
                    cfg.load()
                    cfg.ssl = self.ctx
                    srv = uvicorn.Server(cfg)
                    srv.lifespan = cfg.lifespan_class(cfg)
                    await srv.startup(sockets=[sock])
                    self.servers.append(srv)
                self.owner = p
            except Exception:
                for s in sockets:
                    s.close()
                await self.stop()
                raise HTTPException(503)

    async def stop(self):
        self.owner = None
        for s in self.servers:
            await s.shutdown()
        self.servers = []

    async def walk(self, p):
        """Check the two owned services and their declared JSON links only."""
        from html.parser import HTMLParser
        import httpx, hashlib, time

        class Links(HTMLParser):
            def __init__(self):
                super().__init__()
                self.paths = set()

            def handle_starttag(self, tag, attrs):
                if tag == "a":
                    self.paths.add(dict(attrs).get("href"))

        if self.lock.locked():
            raise HTTPException(409)
        async with self.lock:
            if self.owner != p:
                raise HTTPException(403)
            if time.monotonic() - getattr(self, "last_walk", -10) < 3:
                raise HTTPException(429)
            self.last_walk = time.monotonic()
            for port, (_, link, _) in sites.items():
                for path in ("/", link):
                    self.check(p, path, "https", port)
            context = ssl.create_default_context(cadata=self.anchor)
            records = []
            try:
                async with asyncio.timeout(8), httpx.AsyncClient(
                    verify=context, trust_env=False, timeout=2, follow_redirects=False
                ) as client:
                    for port, (_, link, _) in sites.items():
                        for path in ("/", link):
                            if self.owner != p:
                                raise HTTPException(409)
                            self.check(p, path, "https", port)
                            async with client.stream(
                                "GET", f"https://127.0.0.1:{port}{path}"
                            ) as response:
                                tls = response.extensions[
                                    "network_stream"
                                ].get_extra_info("ssl_object")
                                fingerprint = hashlib.sha256(
                                    tls.getpeercert(binary_form=True)
                                ).hexdigest()
                                if (
                                    fingerprint
                                    != self.cert.fingerprint(hashes.SHA256()).hex()
                                ):
                                    raise HTTPException(502)
                                response.raise_for_status()
                                body = await response.aread()
                                if path == "/":
                                    links = Links()
                                    links.feed(body.decode())
                                    if link not in links.paths:
                                        raise HTTPException(502)
                                records.append(
                                    dict(
                                        traffic=response.headers["x-lab-record"],
                                        port=port,
                                        path=path,
                                        protocol=tls.version(),
                                        cipher=tls.cipher()[0],
                                        fingerprint=fingerprint,
                                        status=response.status_code,
                                        bytes=len(body),
                                        sha256=hashlib.sha256(body).hexdigest(),
                                    )
                                )
            except (httpx.HTTPError, TimeoutError, KeyError, AttributeError) as exc:
                raise HTTPException(502, "Loopback verification failed") from exc
            with engine.begin() as c:
                audit(
                    c,
                    p,
                    "Verified local HTTPS responses "
                    + ", ".join(x["traffic"] for x in records),
                )
            self.changed(p)
            return dict(records=records)
