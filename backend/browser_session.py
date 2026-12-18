"""Owner-only, isolated browser with scoped navigation metrics."""

import json
import sys
import tempfile
import ipaddress
from cryptography import x509
import os
from urllib.parse import urlsplit
from .post_summary import save_summary
from .browser_diagnostics import save_diagnostics, save_performance
import re
import secrets
import subprocess
import threading
from pathlib import Path

from fastapi import HTTPException, Request
from pydantic import BaseModel
from .assessment import permitted
from .db import engine, insert, now, MODE
from .local_demo import start_demo
from contextlib import ExitStack


class Launch(BaseModel):
    host: str
    certificate: str = ""
    performance: bool = False
    path: str = "/"
    demo: bool = False


def performance_allowed(cfg, origin, path):
    if not re.fullmatch(
        r"https?://[a-z0-9.-]+(?::[1-9][0-9]{0,4})?", origin
    ) or not re.fullmatch(r"/[a-zA-Z0-9_./-]{0,239}", path):
        return False
    u = urlsplit(origin)
    try:
        if u.port in (8765, 8766, 8767):
            return False
    except ValueError:
        return False
    return permitted(cfg, dict(scheme=u.scheme, host=u.netloc, path=path))


def validate_ca(host, pem):
    if (
        not host.startswith("https://")
        or len(pem) > 16384
        or not re.fullmatch(
            r"-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----",
            pem.strip(),
        )
    ):
        raise HTTPException(422)
    try:
        ca = x509.load_pem_x509_certificate(pem.encode())
        ext = ca.extensions.get_extension_for_class(x509.NameConstraints)
        basic = ca.extensions.get_extension_for_class(x509.BasicConstraints).value
        target = urlsplit(host).hostname
        expected = (
            x509.IPAddress(ipaddress.ip_network("127.0.0.1/32"))
            if target == "127.0.0.1"
            else x509.DNSName("localhost")
        )
        if not (
            basic.ca and ext.critical and ext.value.permitted_subtrees == [expected]
        ):
            raise HTTPException(422)
    except (ValueError, x509.ExtensionNotFound):
        raise HTTPException(422)


def install(app, project, changed, key):
    lock = threading.Lock()
    sessions = {}

    def owner(request):
        if not secrets.compare_digest(
            request.headers.get("authorization", "").encode(),
            ("Bearer " + key).encode(),
        ):
            raise HTTPException(403)

    def allowed(cfg, host, path):
        if not re.fullmatch(
            r"https?://(?:127\.0\.0\.1|localhost)(?::[1-9][0-9]{0,4})?", host
        ):
            return False
        u = urlsplit(host)
        try:
            if u.port in (8765, 8766, 8767) or (u.port and u.port > 65535):
                return False
        except ValueError:
            return False
        return bool(re.fullmatch(r"/[a-zA-Z0-9_./-]{0,239}", path)) and permitted(
            cfg, dict(scheme=u.scheme, host=u.netloc, path=path)
        )

    def collect(p, host, proc, resources, performance_path):
        try:
            for line in proc.stdout:
                event = json.loads(line)
                with lock:
                    if sessions[p]["process"] is not proc:
                        break
                    if "state" in event:
                        sessions[p]["state"] = event["state"]
                        continue
                    if performance_path:
                        path = event["path"]
                        if path != performance_path and not path.startswith(
                            performance_path.rstrip("/") + "/"
                        ):
                            continue
                        with engine.begin() as c:
                            cfg = project(c, p)
                            if not performance_allowed(
                                cfg, host, path
                            ) or not performance_allowed(cfg, host, performance_path):
                                continue
                            if not save_performance(
                                c, p, host + performance_path, event.get("timings")
                            ):
                                continue
                        sessions[p]["count"] += 1
                        sessions[p]["state"] = "recording"
                        changed(p)
                        continue
                    with engine.begin() as c:
                        if not allowed(project(c, p), host, event["path"]):
                            continue
                        mime = event["mime"]
                        if not re.fullmatch(r"[a-z0-9.+_-]+/[a-z0-9.+_-]+", mime):
                            mime = "application/octet-stream"
                        u = urlsplit(host)
                        item = insert(
                            c,
                            p,
                            now(),
                            u.netloc,
                            event["path"],
                            event["method"],
                            event["status"],
                            event["ms"],
                            event["size"],
                            mime,
                            "",
                            direction=event["kind"],
                            scheme=u.scheme,
                        )
                        c.exec_driver_sql(
                            "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                            item,
                        )
                        save_diagnostics(
                            c, item, event.get("diagnostics"), event.get("timings"),
                            event.get("scriptControls"),
                        )
                        if event["method"] == "POST":
                            save_summary(c, item[0], event.get("numericId"))
                    sessions[p]["count"] += 1
                    sessions[p]["state"] = "open"
                    changed(p)
        finally:
            proc.stdin.close()
            code = proc.wait()
            resources.close()
            with lock:
                if sessions[p]["process"] is proc:
                    sessions[p].update(
                        process=None, state="launch failed" if code else "closed"
                    )

    @app.get("/api/{p}/browser")
    def status(p: str, request: Request):
        owner(request)
        with lock:
            record = sessions.get(p, {})
            return dict(
                state=record.get("state", "closed"),
                count=record.get("count", 0),
                active=bool(record.get("process")),
                host=record.get("host", ""),
                performance=record.get("performance", False),
            )

    @app.post("/api/{p}/browser")
    def launch(p: str, data: Launch, request: Request):
        owner(request)
        host = data.host.lower()
        with lock:
            with engine.connect() as c:
                cfg = project(c, p)
                if data.performance:
                    if (
                        data.certificate
                        or data.demo
                        or not performance_allowed(cfg, host, data.path)
                    ):
                        raise HTTPException(403)
                elif data.path != "/" or not allowed(cfg, host, "/"):
                    raise HTTPException(403)
            if any(x["process"] for x in sessions.values()):
                raise HTTPException(409)
            helper = (
                Path(__file__).resolve().parents[1] / "frontend" / "browser-session.cjs"
            )
            if data.performance:
                helper = helper.with_name("page-performance.cjs")
            env = {
                k: v
                for k, v in os.environ.items()
                if not k.startswith(("SUD", "LOCAL_BROWSER_"))
            }
            with ExitStack() as resources:
                certificate = data.certificate
                u = urlsplit(host)
                if data.demo and (
                    data.performance
                    or certificate
                    or u.scheme != "https"
                    or u.port != 8880
                    or MODE == "production"
                ):
                    raise HTTPException(422)
                if (
                    not data.performance
                    and not certificate
                    and u.scheme == "https"
                    and MODE != "production"
                ):
                    if data.demo:
                        with engine.connect() as c:
                            cfg = project(c, p)
                            if not all(
                                allowed(cfg, host, path) for path in ("/one", "/two")
                            ):
                                raise HTTPException(403)
                        certificate = resources.enter_context(start_demo(u.hostname))
                    elif (
                        u.hostname == "127.0.0.1"
                        and u.port in (8878, 8879)
                        and app.state.sites.owner == p
                    ):
                        certificate = app.state.sites.anchor
                if certificate:
                    validate_ca(host, certificate)
                    temp = resources.enter_context(
                        tempfile.TemporaryDirectory(prefix="sudarshan-local-")
                    )
                    env.update(
                        LOCAL_BROWSER_CA=certificate,
                        LOCAL_BROWSER_PROFILE=temp,
                        LOCAL_BROWSER_PYTHON=sys.executable,
                    )
                proc = subprocess.Popen(
                    [
                        "node",
                        str(helper),
                        host + data.path if data.performance else host,
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    env=env,
                    text=True,
                    encoding="utf8",
                )
                cleanup = resources.pop_all()
            sessions[p] = dict(
                process=proc,
                state="starting",
                host=host,
                count=0,
                performance=data.performance,
            )
            threading.Thread(
                target=collect,
                args=(p, host, proc, cleanup, data.path if data.performance else None),
                daemon=True,
            ).start()
        return True

    @app.delete("/api/{p}/browser")
    def stop(p: str, request: Request):
        owner(request)
        with lock:
            proc = sessions.get(p, {}).get("process")
            if proc and proc.poll() is None:
                proc.stdin.close()
        return True
