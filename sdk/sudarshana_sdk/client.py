"""Project-scoped loopback API client."""

from http.client import HTTPConnection
from urllib.parse import urlencode
import json, re


class ApiError(Exception):
    def __init__(self, status: int):
        self.status = status
        super().__init__(f"Sudarshana API returned HTTP {status}")


class Client:
    def __init__(self, token: str):
        if not re.fullmatch(r"svc_[a-zA-Z0-9_-]{43}", token):
            raise ValueError("Expected project service key")
        self._token = token

    def _read(self, suffix: str):
        connection = HTTPConnection("127.0.0.1", 8765, timeout=10)
        try:
            connection.request(
                "GET",
                "/api/v1/projects" + suffix,
                headers={"Authorization": "Bearer " + self._token},
            )
            response = connection.getresponse()
            if response.status != 200:
                raise ApiError(response.status)
            return json.load(response)
        finally:
            connection.close()

    def projects(self) -> list[dict]:
        return self._read("")

    def findings(
        self, project: str, *, offset: int = 0, limit: int = 50, q: str = ""
    ) -> dict:
        if (
            not re.fullmatch(r"[a-zA-Z0-9_-]+", project)
            or offset < 0
            or not 1 <= limit <= 100
            or len(q) > 100
        ):
            raise ValueError("Invalid project, offset, limit or search")
        return self._read(
            f"/{project}/findings?" + urlencode(dict(offset=offset, limit=limit, q=q))
        )
