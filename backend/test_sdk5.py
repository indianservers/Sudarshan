import subprocess, sys, os


def test_sdk(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_sdk5"],
        check=True,
        timeout=60,
        env={
            **os.environ,
            "SUD_DB": str(tmp_path / "sdk.db"),
            "SUDARSHANA_MODE": "test",
        },
    )


if __name__ == "__main__":
    from .main import app, key, origin, TestClient
    from sdk.sudarshana_sdk.client import Client, ApiError
    from unittest.mock import patch
    import json, io, shutil

    client = TestClient(app, base_url=origin)
    headers = {"Authorization": "Bearer " + key}
    p = client.get("/api/v1/projects", headers=headers).json()[0]["id"]
    token = client.post(
        "/api/v1/keys", headers=headers, json={"name": "SDK test", "p": p}
    ).json()["token"]
    sdk = Client(token)
    responses = {}

    class Transport:
        def __init__(self, host, port, timeout):
            assert (host, port) == ("127.0.0.1", 8765)

        def request(self, method, path, headers):
            result = client.request(method, path, headers=headers)
            responses[path] = [result.status_code, result.text]
            self.reader = io.BytesIO(result.content)
            self.reader.status = result.status_code

        def getresponse(self):
            return self.reader

        def close(self):
            pass

    with patch("sdk.sudarshana_sdk.client.HTTPConnection", Transport):
        assert [x["id"] for x in sdk.projects()] == [p]
        assert sdk.findings(p, q="a &b")["items"] == []
        try:
            sdk.findings("foreign")
        except ApiError as err:
            assert err.status in (403, 404)
        else:
            raise AssertionError
    if shutil.which("node"):
        subprocess.run(
            ["node", "sdk/verify.mjs"],
            input=json.dumps(responses),
            text=True,
            check=True,
        )
