"""Bounded, single-process execution of synthetic fixture jobs."""

import asyncio, json, time
from typing import Literal
from fastapi import HTTPException
from pydantic import BaseModel, Field, ConfigDict
from .db import require_lab
from .db import engine, rows, uid, now


class Step(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    op: Literal[
        "Validate",
        "Load request",
        "Set value",
        "Send",
        "Assert status",
        "Check JSON",
        "Compare",
        "Uppercase",
        "Save evidence",
        "Record observation",
        "Approval",
        "Stop",
    ]
    value: str | int | float | bool | None = Field(default=None)
    expected: int = Field(default=200, ge=100, le=599)


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["Astra", "Workflow"]
    steps: list[Step] = Field(min_length=1, max_length=50)
    rate: int = Field(default=2, ge=1, le=4)
    timeout: int = Field(default=4, ge=1, le=10)
    stop: bool = False
    approved: bool = False

    def validate_plan(self):
        if not self.approved:
            raise HTTPException(403)
        if self.kind == "Workflow" and len(self.steps) > 20:
            raise HTTPException(422)
        sent = 0
        for s in self.steps:
            if len(str(s.value)) > 256 or (self.kind == "Astra") != (
                s.op == "Validate"
            ):
                raise HTTPException(422)
            if s.op == "Send":
                sent += 1
            if s.op in [
                "Assert status",
                "Check JSON",
                "Compare",
                "Save evidence",
                "Record observation",
            ] and sent < 1 + (s.op == "Compare"):
                raise HTTPException(422)


def install(app, project, execute, log, changed):
    live = {}
    gate = asyncio.Lock()
    last = 0.0
    with engine.begin() as c:
        c.exec_driver_sql(
            "update jobs set state='Cancelled' where state in ('Running','Pending','Paused')"
        )

    def state(j, status):
        p, event, _ = live[j]
        if status == "Paused":
            event.clear()
        else:
            event.set()
        with engine.begin() as c:
            if not c.exec_driver_sql(
                "update jobs set state=? where id=? and p=?", (status, j, p)
            ).rowcount:
                return
        log(p, "Job", status, 0, j)

    async def process(p, j, plan):
        nonlocal last
        event = live[j][1]
        response = {}
        prev = None
        value = 1
        template = {}
        for seq, s in enumerate(plan.steps, 1):
            await event.wait()
            result = dict(op=s.op, passed=True, expected=s.expected)
            if s.op == "Load request":
                with engine.connect() as c:
                    doc = rows(
                        c,
                        "select data from documents where p=? and id=? and kind='request'",
                        p,
                        s.value,
                    )
                    if not doc:
                        raise HTTPException(404)
                    template = json.loads(doc[0]["data"])["request"]
            elif s.op == "Set value":
                value = s.value
            elif s.op == "Uppercase":
                value = str(value).upper()
            elif s.op == "Approval":
                state(j, "Paused")
                await event.wait()
            elif s.op in ("Validate", "Send"):
                val = s.value if s.op == "Validate" else value
                request = dict(
                    path="/validate",
                    method="POST",
                    body=json.dumps({"value": val}),
                    params={},
                    headers={},
                    expected=s.expected,
                    contains="",
                    maxMs=10000,
                )
                request.update({k: template[k] for k in request if k in template})
                request.update(
                    timeout=plan.timeout, confirmed=True, expected=s.expected
                )
                prev = response.get("body")
                while True:
                    await event.wait()
                    async with gate:
                        await asyncio.sleep(
                            max(0, last + 1 / plan.rate - time.monotonic())
                        )
                        if not event.is_set():
                            continue
                        last = time.monotonic()
                        response = await asyncio.wait_for(
                            execute(p, request, plan.kind, j), plan.timeout
                        )
                        break
                result.update(
                    {k: response[k] for k in ("status", "ms", "size", "passed", "id")}
                )
                if s.op == "Validate":
                    result["input"] = (
                        val
                        if isinstance(val, (bool, int, float))
                        or val in ("", "東京", "2026-02-30", "2024-02-29", None)
                        else f"Text ({len(val)} characters)"
                    )
            elif s.op == "Assert status":
                result.update(
                    status=response["status"], passed=response["status"] == s.expected
                )
            elif s.op == "Check JSON":
                try:
                    result["passed"] = isinstance(json.loads(response["body"]), dict)
                except ValueError:
                    result["passed"] = False
            elif s.op == "Compare":
                result["passed"] = prev == response["body"]
            elif s.op in ("Record observation", "Save evidence"):
                eid = uid()
                with engine.begin() as c:
                    c.exec_driver_sql(
                        "insert into documents (id,p,t,kind,title,data) values(?,?,?,?,?,?)",
                        (
                            eid,
                            p,
                            now(),
                            "evidence",
                            "Workflow observation",
                            json.dumps(
                                dict(
                                    text=f"Run {j}, response {response['id']}, HTTP {response['status']}",
                                    status="Observation",
                                )
                            ),
                        ),
                    )
                result["evidence"] = eid
            with engine.begin() as c:
                c.exec_driver_sql(
                    "insert into results values(?,?,?,?,?,?)",
                    (uid(), p, now(), j, seq, json.dumps(result)),
                )
            if s.op == "Stop" or (plan.stop and not result["passed"]):
                break
            await asyncio.sleep(0.05)

    async def run(p, j, plan):
        try:
            if live[j][1].is_set():
                state(j, "Running")
            await asyncio.wait_for(process(p, j, plan), 120)
            state(j, "Completed")
        except asyncio.CancelledError:
            state(j, "Cancelled")
        except Exception:
            state(j, "Failed")
        finally:
            live.pop(j, None)

    @app.post("/api/{p}/jobs")
    async def start(p: str, plan: Plan):
        require_lab()
        plan.validate_plan()
        if len(live) >= 4 or sum(x[0] == p for x in live.values()) >= 2:
            raise HTTPException(429)
        j = uid()
        with engine.begin() as c:
            if project(c, p).get("archived"):
                raise HTTPException(403)
            c.exec_driver_sql(
                "insert into jobs values(?,?,?,?,?,?)",
                (j, p, now(), plan.kind, "Pending", len(plan.steps)),
            )
        event = asyncio.Event()
        event.set()
        live[j] = (p, event, asyncio.create_task(run(p, j, plan)))
        return j

    @app.get("/api/{p}/jobs")
    def history(p: str):
        with engine.connect() as c:
            project(c, p)
            jobs = rows(
                c, "select * from jobs where p=? order by rowid desc limit 50", p
            )
            for job in jobs:
                job["results"] = [
                    json.loads(r["data"])
                    for r in rows(
                        c,
                        "select data from results where p=? and job=? order by seq",
                        p,
                        job["id"],
                    )
                ]
            return jobs

    async def cancel(j):
        task = live[j][2]
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        if j in live:
            state(j, "Cancelled")
            live.pop(j)

    @app.post("/api/{p}/jobs/{j}/{action}")
    async def control(p: str, j: str, action: Literal["pause", "resume", "cancel"]):
        if j not in live or live[j][0] != p:
            raise HTTPException(404)
        if action == "cancel":
            await cancel(j)
        else:
            state(j, "Paused" if action == "pause" else "Running")
        return True

    @app.post("/api/emergency/stop")
    async def shutdown():
        if hasattr(app.state, "stop_assessments"):
            await app.state.stop_assessments()
        await asyncio.gather(*(cancel(j) for j in list(live)))
        return True

    return shutdown
