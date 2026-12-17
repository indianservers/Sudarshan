"""Provider integration against in-memory response streams only."""

import os, sys, subprocess


def test_adapters(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_providers4"],
        env={
            **os.environ,
            "SUD_DB": str(tmp_path / "isolated.db"),
            "SUDARSHANA_MODE": "production",
        },
        check=True,
        timeout=35,
    )


if __name__ == "__main__":
    import httpx, json
    from .main import app, key, origin
    from . import providers4 as mod
    from fastapi.testclient import TestClient

    calls = []

    def answer(req):
        calls.append(req.url.host)
        if req.method == "GET":
            return httpx.Response(200, json={"models": [{"name": "demo"}]})
        assert "single word ready" in req.content.decode()
        if req.url.path == "/api/chat":
            return httpx.Response(
                200, content=b'{"message":{"content":"ready"},"eval_count":1}\n'
            )
        if req.url.host == "api.anthropic.com":
            data = dict(delta=dict(text="ready"))
        elif req.url.host == "generativelanguage.googleapis.com":
            data = dict(candidates=[dict(content=dict(parts=[dict(text="ready")]))])
        else:
            data = dict(
                choices=[dict(delta=dict(content="ready"))],
                usage=dict(prompt_tokens=10, completion_tokens=2),
            )
        return httpx.Response(
            200, content=("data: " + json.dumps(data) + "\n\n").encode()
        )

    mod.client = lambda: httpx.AsyncClient(transport=httpx.MockTransport(answer))
    os.environ["SUD_COMPATIBLE_URL"] = "https://mock.example/v1"
    with TestClient(
        app, base_url=origin, headers={"Authorization": "Bearer " + key}
    ) as api:

        def create():
            return (
                "/api/"
                + api.post("/api/projects", json={"name": "Provider tests"}).json()
                + "/providers4"
            )

        base = create()
        other = create()
        assert (
            api.get(base + "/discover?vendor=Ollama&port=11434").json()[0]["name"]
            == "demo"
        )
        for v in [*mod.LOCAL, *mod.CLOUD]:
            os.environ[mod.keyname(v)] = "PRIVATE_DEMO"
            cfg = dict(
                vendor=v, model="toy", inputPrice=1, outputPrice=2, priced="2020-01-01"
            )
            i = api.post(base + "/model", json=cfg).json()
            test = "/test/" + i
            assert api.post(other + test + "?approved=true").status_code == 403
            if v in mod.CLOUD:
                assert api.post(
                    base + "/policy", json=dict(enabled=True, cloud=False)
                ).is_success
                assert api.post(base + test + "?approved=true").status_code == 403
                assert api.post(
                    base + "/policy", json=dict(enabled=True, cloud=True)
                ).is_success
                assert api.post(base + test).status_code == 403
            response = api.post(base + test + "?approved=true")
            assert response.is_success, response.text
            assert api.delete(base + "/model/" + i).is_success
            assert api.post(base + test + "?approved=true").status_code == 403
        result = api.get(base)
        assert "PRIVATE_DEMO" not in result.text
        assert len(result.json()["history"]) == 6
        assert (
            next(x for x in result.json()["history"] if x["vendor"] == "OpenAI")[
                "estimate"
            ]
            == 0.000014
        )
        cfg.update(vendor="OpenAI", limit=0.000001)
        i = api.post(base + "/model", json=cfg).json()
        assert api.post(base + "/test/" + i + "?approved=true").status_code == 422
        assert api.post(base + "/global", json=dict(enabled=False)).is_success
        assert api.get(other + "/discover?vendor=Ollama&port=11434").status_code == 403
        assert len(calls) == 7
