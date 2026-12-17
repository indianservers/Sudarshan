"""Run from the repository root with python -m scripts.workbench_benchmark."""

import json, os, tempfile, time, statistics
from pathlib import Path
import psutil
from fastapi.testclient import TestClient

with tempfile.TemporaryDirectory() as directory:
    os.environ["SUD_DB"] = str(Path(directory) / "bench.db")
    from backend.main import app, origin, key
    from backend.db import engine, uid, now

    with TestClient(
        app, base_url=origin, headers={"Authorization": "Bearer " + key}
    ) as api:
        rules = [
            dict(host="127.0.0.1", port=8877, path="/", scheme="http", state="Approved")
        ]
        p = api.post(
            "/api/projects", json=dict(name="Synthetic benchmark", rules=rules)
        ).json()
        path = "/api/" + p
        with engine.begin() as c:
            docs = [
                (
                    uid(),
                    p,
                    now(),
                    "request",
                    f"Fixture {i}",
                    json.dumps({"request": {"method": "GET", "path": "/products"}}),
                )
                for i in range(2000)
            ]
            c.exec_driver_sql("insert into documents values(?,?,?,?,?,?)", docs)
            jobs = [(uid(), p, now(), "Astra", "Completed", 50) for _ in range(50)]
            c.exec_driver_sql("insert into jobs values(?,?,?,?,?,?)", jobs)
            c.exec_driver_sql(
                "insert into results values(?,?,?,?,?,?)",
                [
                    (
                        uid(),
                        p,
                        now(),
                        j[0],
                        n,
                        json.dumps(
                            dict(
                                op="Validate",
                                status=200,
                                input=n,
                                expected=200,
                                ms=1,
                                size=17,
                                passed=True,
                            )
                        ),
                    )
                    for j in jobs
                    for n in range(1, 51)
                ],
            )
        for endpoint in ["/jobs", "/work"]:
            times = []
            for i in range(5):
                start = time.perf_counter()
                r = api.get(path + endpoint)
                r.raise_for_status()
                times.append((time.perf_counter() - start) * 1000)
            value = r.json()
            count = (
                len(value["docs"])
                if endpoint == "/work"
                else sum(len(j["results"]) for j in value)
            )
            print(
                endpoint,
                count,
                "rows",
                round(statistics.median(times), 2),
                "ms median",
                len(r.content),
                "bytes",
            )
        start = time.perf_counter()
        replay = api.post(path + "/replay", json={"method": "GET", "path": "/large"})
        replay.raise_for_status()
        assert replay.json()["size"] == 65536
        print("64 KiB", round((time.perf_counter() - start) * 1000, 2), "ms")
        plan = dict(
            kind="Astra",
            steps=[dict(op="Validate", value=1)] * 10,
            approved=True,
            rate=4,
        )
        for _ in range(2):
            api.post(path + "/jobs", json=plan).raise_for_status()
        time.sleep(0.4)
        start = time.perf_counter()
        api.post("/api/emergency/stop").raise_for_status()
        print("stop 2 jobs", round((time.perf_counter() - start) * 1000, 2), "ms")
        assert [j["state"] for j in api.get(path + "/jobs").json()[:2]] == [
            "Cancelled"
        ] * 2
        print("RSS", round(psutil.Process().memory_info().rss / 2**20, 2), "MiB")
