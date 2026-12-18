"""Session-bound HTTPS sample app, with no forwarding or request logging."""

from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from fastapi import HTTPException
from .sites import LoopbackTLS

PAGE = b"""<!doctype html><html lang="en"><meta charset=utf-8>
<title>Sudarshan | Local HTTPS lab</title>
<style>body{background:#10172b;color:#edf4ff;font:18px/1.6 system-ui;margin:12% auto;max-width:680px;padding:24px}
small{color:#76e0ce;letter-spacing:.14em}h1{font-size:40px;margin:12px 0}
div{border-top:1px solid #394661;padding:16px 0}strong{float:right;color:#76e0ce}p{color:#c4cde2}</style>
<small>SUDARSHAN / LOCAL HTTPS LAB</small><h1>Browser check</h1>
<p>This session uses a temporary certificate. Each page load sends two sample requests to this local server.</p>
<div>Fetch &middot; JSON with numeric ID <strong id="one">Sending</strong></div>
<div>XHR &middot; Form without ID <strong id="two">Sending</strong></div>
<p>Open Traffic History in Sudarshan to review the requests. Ask Astra how many POST requests have plain ID parameters.</p>
<script>
fetch('/one',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:7})})
.then(r=>document.querySelector('#one').textContent='HTTP '+r.status)
.catch(()=>document.querySelector('#one').textContent='Failed')
const x=new XMLHttpRequest()
x.open('POST','/two')
x.setRequestHeader('Content-Type','application/x-www-form-urlencoded')
x.onloadend=()=>document.querySelector('#two').textContent=x.status?'HTTP '+x.status:'Failed'
x.send('color=blue')
</script></html>"""


@contextmanager
def start_demo(hostname):
    tls = LoopbackTLS(hostname)

    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            self.request.settimeout(5)
            self.request = tls.ctx.wrap_socket(self.request, server_side=True)
            super().setup()

        def log_message(self, *args):
            pass

        def do_GET(self):
            self.reply("/", PAGE, "text/html")

        def do_POST(self):
            if self.path not in ("/one", "/two"):
                return self.send_error(404)
            self.reply(self.path, b'{"ok":true}', "application/json")

        def reply(self, path, body, mime):
            if self.path != path or self.headers.get("Host") != hostname + ":8880":
                return self.send_error(404)
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
            )
            self.end_headers()
            self.wfile.write(body)

    class LocalServer(ThreadingHTTPServer):
        allow_reuse_address = False

    try:
        server = LocalServer(("127.0.0.1", 8880), Handler)
    except OSError:
        raise HTTPException(409, "Loopback lab port 8880 is busy")
    with server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield tls.anchor
        finally:
            server.shutdown()
            worker.join()
