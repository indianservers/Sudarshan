"""Run from the repository root. Firefox builds its own temporary client."""

import base64
import hashlib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
import json
import os
import secrets
import socket
import sys
import subprocess
import threading
import time
from tempfile import TemporaryDirectory

import uvicorn


def run():
    with TemporaryDirectory() as storage, socket.socket() as listener:
        os.environ.update(
            SUDARSHANA_MODE="test",
            SUD_KEY=secrets.token_hex(),
            SUD_DB=storage + "/check.db",
            SUD_HTTPS="0",
            SUD_BACKUP_KEY=base64.b64encode(secrets.token_bytes(32)).decode(),
        )
        from backend import main

        if "--firefox" in sys.argv:
            # Use a fresh isolated frontend so tests never serve stale dashboard code.
            ui = os.path.join(storage, "ui")
            subprocess.run(
                [
                    "node",
                    "node_modules/vite/bin/vite.js",
                    "build",
                    "--outDir",
                    ui,
                    "--logLevel",
                    "error",
                ],
                cwd="frontend",
                check=True,
                stdout=subprocess.DEVNULL,
            )
            app_mount = next(
                route
                for route in main.app.routes
                if isinstance(getattr(route, "app", None), main.StaticFiles)
                and route.path == ""
            )
            app_mount.app = main.StaticFiles(directory=ui, html=True)

        listener.bind(("127.0.0.1", 0))
        main.port = listener.getsockname()[1]
        main.origin = f"http://127.0.0.1:{main.port}"
        with main.engine.begin() as db:
            project = db.exec_driver_sql("select id from projects limit 1").scalar_one()
            schema = db.exec_driver_sql(
                "select version_num from alembic_version"
            ).scalar_one()
            for kind in ("license", "update"):
                signer = Ed25519PrivateKey.generate()
                os.environ["SUD_" + kind.upper() + "_PUBLIC"] = base64.b64encode(
                    signer.public_key().public_bytes_raw()
                ).decode()
                payload = json.dumps(
                    dict(
                        product="SUDARSHANA",
                        kind=kind,
                        organization="QA",
                        features=[],
                        edition="Academic",
                        expires="2099-12-31",
                        notes="Fixture",
                        version="1.1.0",
                        schemas=[schema],
                        sha256=hashlib.sha256(b"fixture").hexdigest(),
                    )
                )
                os.environ["FIXTURE_" + kind] = json.dumps(
                    dict(
                        payload=payload,
                        signature=base64.b64encode(
                            signer.sign(payload.encode())
                        ).decode(),
                    )
                )
            finding, evidence = main.uid(), main.uid()
            if "--firefox" in sys.argv:
                db.exec_driver_sql(
                    "insert into ops_schedule values(?,?,?,?,?,?,?,?,?)",
                    (
                        main.uid(),
                        project,
                        main.now(),
                        "fixture",
                        main.now() + 86400,
                        json.dumps({"profile": "Calendar fixture", "limit": 1}),
                        "Paused",
                        "",
                        "",
                    ),
                )
            db.exec_driver_sql(
                "insert into documents values(?,?,?,?,?,?)",
                (
                    evidence,
                    project,
                    main.now(),
                    "evidence",
                    "Sample review",
                    json.dumps(dict(synthetic=True, assessmentFinding=finding)),
                ),
            )
            data = dict(
                synthetic=True,
                severity="High",
                status="Needs Review",
                confidence="Requires review",
                links=[evidence],
                count=1,
                assessmentFinding=finding,
                endpoint="https://api.atlas.test/",
                host="api.atlas.test",
                path="/",
                rule=next(iter(main.astra.rules)),
            )
            db.exec_driver_sql(
                "insert into documents values(?,?,?,?,?,?)",
                (
                    finding,
                    project,
                    main.now(),
                    "finding",
                    "Quarterly review",
                    json.dumps(data),
                ),
            )
            if "--firefox" in sys.argv:
                for index in range(50):
                    item = main.uid()
                    copy = dict(data, assessmentFinding=item, severity="Low")
                    if index == 49:
                        copy.pop("host")
                    db.exec_driver_sql(
                        "insert into documents values(?,?,?,?,?,?)",
                        (
                            item,
                            project,
                            main.now() - 60 - index,
                            "finding",
                            f"Sample {index}",
                            json.dumps(copy),
                        ),
                    )
        server = uvicorn.Server(
            uvicorn.Config(main.app, log_level="error", access_log=False)
        )
        worker = threading.Thread(
            target=server.run, kwargs={"sockets": [listener]}, daemon=True
        )
        worker.start()
        try:
            for _ in range(100):
                if server.started:
                    break
                time.sleep(0.05)
            assert server.started
            subprocess.run(
                [
                    "node",
                    (
                        "frontend/firefox-admin.cjs"
                        if "--firefox" in sys.argv
                        else "frontend/remediation-e2e.cjs"
                    ),
                ],
                check=True,
                env=dict(
                    os.environ,
                    REVIEW_URL=main.origin,
                    SUD_BACKUP_KEY="",
                    FIXTURE_PROJECT=project,
                ),
                timeout=240,
            )
        finally:
            server.should_exit = True
            worker.join(10)
            main.engine.dispose()


if __name__ == "__main__":
    run()
