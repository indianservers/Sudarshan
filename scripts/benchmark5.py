"""Run from the repository root using python -m scripts.benchmark5."""

import asyncio, os, platform, tempfile, json, secrets
from pathlib import Path
from time import perf_counter
import httpx, psutil


async def benchmark(folder):
    file = Path(folder) / "bench.db"
    os.environ.update(SUD_DB=str(file), SUDARSHANA_MODE="test")
    from backend.main import app, engine, now, identity5, project

    assert Path(engine.url.database).resolve() == file.resolve()
    print(
        platform.system(),
        platform.release(),
        platform.machine(),
        platform.processor(),
        platform.python_version(),
        psutil.cpu_count(),
        "logical CPUs",
        round(psutil.virtual_memory().total / 2**30, 1),
        "GiB",
    )
    t = now()
    tokens = [secrets.token_urlsafe() for i in range(50)]
    with engine.begin() as c:
        execute = c.exec_driver_sql
        p = execute("select id from projects limit 1").scalar_one()
        execute("insert into organizations values('org',?,'Benchmark','{}')", (t,))
        execute("insert into business_units values('unit',?,'org','Engineering')", (t,))
        execute("insert into workspaces values('ws',?,'unit','Test',0)", (t,))
        execute("insert into project_spaces values('sp',?,'ws',?)", (t, p))
        for i, token in enumerate(tokens):
            execute(
                "insert into members values(?,?,'org',?,'Reviewer','','team',1)",
                (str(i), t, f"user{i}"),
            )
            execute(
                "insert into local_sessions values(?,?,?,?,?)",
                (str(i), t, str(i), identity5.digest("member_" + token), t + 600),
            )
        assert project(c, p)["rules"][0]["state"] == "Approved"
        execute("delete from traffic where p=?", (p,))
    start = perf_counter()
    with engine.begin() as c:
        for base in range(0, 100000, 1000):
            c.exec_driver_sql(
                "insert into traffic values(?,?,?,'api.atlas.test',?,'GET',200,20,2,'application/json','{}','','','https',0,'')",
                [
                    (str(i), p, t - i, "/bench/" + str(i % 1000))
                    for i in range(base, base + 1000)
                ],
            )
    print("Traffic batch load", round(perf_counter() - start, 3))
    rule = next(iter(identity5.rules))
    with engine.begin() as c:
        c.exec_driver_sql(
            "insert into documents values(?,?,?,'finding','Synthetic benchmark',?)",
            [
                (
                    str(i),
                    p,
                    t - i,
                    json.dumps(
                        dict(
                            rule=rule,
                            synthetic=True,
                            assessmentFinding=True,
                            links=[str(i)],
                            endpoint="https://api.atlas.test/bench/" + str(i % 1000),
                            severity="Low",
                            status="Open",
                        )
                    ),
                )
                for i in range(10000)
            ],
        )
        print(
            "Transactions, endpoints",
            tuple(
                c.exec_driver_sql(
                    "select count(*),count(distinct path) from traffic"
                ).one()
            ),
        )
    print("Database MiB", round(file.stat().st_size / 2**20, 2))
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1:8765"
    ) as client:

        async def request(token, path):
            start = perf_counter()
            r = await client.get(
                path, headers={"Authorization": "Bearer member_" + token}
            )
            r.raise_for_status()
            return perf_counter() - start, r.json()

        start = perf_counter()
        results = await asyncio.gather(
            *(request(x, f"/api/{p}/ops5/academy") for x in tokens)
        )
        print(
            "50 reads wall, p50, p95",
            round(perf_counter() - start, 3),
            *[round(sorted(x[0] for x in results)[k], 3) for k in [24, 47]],
        )
        for offset in (0, 9950):
            elapsed, page = await request(
                tokens[0], f"/api/v1/projects/{p}/findings?offset={offset}"
            )
            print(
                "Findings offset, total, rows, latency",
                offset,
                page["total"],
                len(page["items"]),
                round(elapsed, 3),
            )
            assert page["total"] == 10000 and len(page["items"]) == 50
    start = perf_counter()
    with engine.connect() as c, (Path(folder) / "traffic.ndjson").open("wb") as output:
        for row in c.exec_driver_sql(
            "select * from traffic where p=? order by t desc", (p,)
        ).mappings():
            output.write(json.dumps(dict(row)).encode() + b"\n")
        print(
            "Traffic dump MiB, seconds",
            round(output.tell() / 2**20, 2),
            round(perf_counter() - start, 3),
        )
    from backend.main import key

    with engine.begin() as c:
        c.exec_driver_sql(
            "insert into projects select 'second','Second',config,created,updated,demo from projects where id=?",
            (p,),
        )
        c.exec_driver_sql(
            "insert into traffic select 'copy'||id,'second',t,host,path,method,status,ms,size,mime,body,sid,direction,scheme,star,note from traffic where p=? order by t desc limit 10",
            (p,),
        )
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://127.0.0.1:8765",
        headers={"Authorization": "Bearer " + key},
    ) as client:
        due = now() + 2
        for project_id in (p, "second"):
            path = f"/api/{project_id}/ops5"
            (await client.post(path, json=dict(action="Register"))).raise_for_status()
            spec = dict(profile="Headers", due=due, limit=10)
            preview = (
                (await client.post(path + "/schedule", json=spec))
                .raise_for_status()
                .json()
            )
            assert len(preview["targets"]) == 10
            (
                await client.post(
                    path + "/schedule",
                    json=dict(**spec, token=preview["token"], approved=True),
                )
            ).raise_for_status()
        while now() < due:
            await asyncio.sleep(0.05)
        start = perf_counter()
        await app.state.ops_tick()
        for _ in range(120):
            with engine.connect() as c:
                states = list(
                    c.exec_driver_sql("select state from ops_schedule").scalars()
                )
            if states == ["Completed", "Completed"]:
                break
            await asyncio.sleep(0.1)
            await app.state.ops_tick()
        print("Two local reviews", states, round(perf_counter() - start, 3))
        assert states == ["Completed", "Completed"]
    engine.dispose()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        asyncio.run(benchmark(folder))
