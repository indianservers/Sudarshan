import asyncio
from .health6 import Periodic


def test_retry_recovery_and_cancel(caplog):
    async def exercise():
        calls = []

        async def call():
            calls.append(1)
            if len(calls) == 1:
                raise RuntimeError("sensitive data")

        task = Periodic("Fixture", 3, call)
        await task.once()
        assert task.report()["state"] == "Retrying"
        assert task.report()["error"] == "RuntimeError"
        assert task.report()["lastSuccess"] is None
        assert "sensitive data" not in caplog.text
        loop = asyncio.create_task(task.run())
        await asyncio.sleep(0)
        assert task.report()["lastSuccess"] and task.report()["failures"] == 0
        task.last_attempt -= 50
        assert task.report()["state"] == "Stale"
        loop.cancel()
        await asyncio.gather(loop, return_exceptions=True)
        assert task.report()["state"] == "Stopped"

    asyncio.run(exercise())
