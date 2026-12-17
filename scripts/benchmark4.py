"""Offline timings in a fresh test database. No external models, accounts or requests."""

import os, sys, tempfile, statistics, subprocess
from pathlib import Path

if len(sys.argv) == 1:
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(
            [sys.executable, __file__, "worker"],
            env={
                **os.environ,
                "SUDARSHANA_MODE": "test",
                "SUD_DB": str(Path(d) / "bench.db"),
            },
            check=True,
        )
    sys.exit()
if sys.argv[1:] != ["worker"] or os.environ.get("SUDARSHANA_MODE") != "test":
    raise SystemExit(1)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
from backend.main import app, key, origin
import psutil, json

with TestClient(
    app, base_url=origin, headers={"Authorization": "Bearer " + key}
) as api:
    base = "/api/" + api.get("/api/projects").json()[0]["id"]

    def post(path, **kw):
        r = api.post(base + path, json=kw)
        r.raise_for_status()
        return r.json()

    def ext(op, **kw):
        return post("/ext", action=op, **kw)

    spec = api.get(base + "/ext").json()["registry"][0]
    entry = dict(name=spec["name"], digest=spec["digest"])
    ext("Install", approved=True, **entry)
    ext("Enable", **entry)
    post(
        "/astra/library",
        collection="Test",
        title="Policy",
        source="Synthetic",
        approved=True,
        verified="2025-01-01",
        text="Review response configuration and retain evidence. " * 80,
    )
    record = api.get(base + "/astra").json()["records"][0]["id"]
    q = dict(
        question="Explain response configuration", knowledge=True, records=[record]
    )
    samples = []
    for n in range(10):
        retrieval = api.get(base + "/astra/search?q=response").json()["ms"]
        search = post("/analytics/search", q="Find all responses with status code 500")[
            "elapsed"
        ]
        ext("Run", **entry)
        execution = api.get(base + "/ext").json()["activity"][0]["ms"]
        preview = post("/astra/preview", **q)
        r = api.post(base + "/astra/ask", json=dict(q, token=preview["token"]))
        r.raise_for_status()
        a = json.loads(r.text.splitlines()[-1])
        samples.append((retrieval, search, execution, a["first"], a["ms"]))
    print(
        "Median ms over ten runs · retrieval, search, extension, first offline chunk, offline generation"
    )
    print([round(statistics.median(col), 3) for col in zip(*samples)])
    print(
        "Whole test process RSS MiB",
        round(psutil.Process().memory_info().rss / 2**20, 1),
    )
