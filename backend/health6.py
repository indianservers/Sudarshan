"""In-process health for periodic work. No exception text or project data leaves the worker."""

import asyncio
import logging
import time


class Periodic:
    def __init__(self, name, interval, call):
        self.name, self.interval, self.call = name, interval, call
        self.last_ok = None
        self.last_attempt = None
        self.failures = 0
        self.error = ""
        self.state = "Not started"

    def report(self):
        status = self.state
        if (
            status in {"Running", "Healthy"}
            and time.time() - self.last_attempt > self.interval + 30
        ):
            status = "Stale"
        return dict(
            state=status,
            lastSuccess=self.last_ok,
            attempted=self.last_attempt,
            failures=self.failures,
            error=self.error,
        )

    async def once(self):
        self.last_attempt = int(time.time())
        self.state = "Running"
        try:
            await self.call()
        except Exception as exc:
            self.failures += 1
            self.error = type(exc).__name__
            self.state = "Retrying"
            logging.getLogger(__name__).error("%s failed (%s)", self.name, self.error)
        else:
            self.last_ok = int(time.time())
            self.state, self.error, self.failures = "Healthy", "", 0

    async def run(self):
        try:
            while True:
                await self.once()
                await asyncio.sleep(
                    min(self.interval, 30) if self.failures else self.interval
                )
        finally:
            self.state = "Stopped"
