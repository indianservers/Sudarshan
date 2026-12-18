"""Offline end-to-end checks using real TLS and a disposable Firefox profile."""

import json
import os
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from backend.sites import LoopbackTLS


class App(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Set-Cookie", "synthetic=PRIVATE_VALUE; Secure; HttpOnly")
        self.end_headers()
        self.wfile.write(
            b"<html><title>Local page</title><body>PRIVATE_VALUE</body></html>"
        )

    def log_message(self, *args):
        pass


def run():
    tls = LoopbackTLS("127.0.0.1")
    with TemporaryDirectory() as temp, ThreadingHTTPServer(
        ("127.0.0.1", 0), App
    ) as server, ThreadingHTTPServer(("127.0.0.1", 0), App) as other:
        server.socket = tls.ctx.wrap_socket(server.socket, server_side=True)
        profile = Path(temp) / "fixture-profile"
        executable = subprocess.check_output(
            ["node", "-p", "require('playwright').firefox.executablePath()"],
            cwd="frontend",
            text=True,
        ).strip()
        subprocess.run(
            [sys.executable, "scripts/profile.py", str(profile), executable],
            input=tls.anchor.encode(),
            check=True,
        )
        for service in (server, other):
            Thread(target=service.serve_forever, daemon=True).start()
        try:
            result = subprocess.run(
                [
                    "node",
                    "frontend/page-performance-test.cjs",
                    str(profile),
                    str(server.server_port),
                    str(other.server_port),
                ],
                check=True,
                timeout=70,
                stdout=subprocess.PIPE,
                text=True,
            )
            print(result.stdout)
            sample = json.loads(result.stdout.splitlines()[0])
            os.environ.update(
                SUDARSHANA_MODE="test", SUD_DB=str(Path(temp) / "reports.db")
            )
            from backend.db import engine, init
            from backend.browser_diagnostics import save_performance

            init()
            try:
                with engine.begin() as c:
                    p = c.exec_driver_sql(
                        "select id from projects limit 1"
                    ).scalar_one()
                    site = f"https://127.0.0.1:{server.server_port}/app"
                    assert save_performance(c, p, site, sample)
                engine.dispose()
                with engine.connect() as c:
                    document = c.exec_driver_sql(
                        "select data from policy_reviews where site=? and p=?",
                        (site, p),
                    ).scalar_one()
                    report = json.loads(document)
                    assert report["diagnostics"]["Negotiated TLS"] == sample["protocol"]
                    assert report["elapsedMs"] == sample["elapsed"]
                    assert "PRIVATE_VALUE" not in document
                    print("HTTPS measurements survived database reopen")
            finally:
                engine.dispose()
        finally:
            server.shutdown()
            other.shutdown()


if __name__ == "__main__":
    run()
