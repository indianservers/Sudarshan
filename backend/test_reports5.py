import subprocess, os, sys


def test_reports(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_reports5"],
        env={
            **os.environ,
            "SUD_DB": str(tmp_path / "reports.db"),
            "SUDARSHANA_MODE": "test",
        },
        check=True,
        timeout=35,
    )


if __name__ == "__main__":
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from .db import engine, init
    from .reports5 import install
    from io import BytesIO
    from pypdf import PdfReader
    from openpyxl import load_workbook
    from docx import Document
    import json

    init()
    app = FastAPI()
    install(
        app,
        lambda c, p: json.loads(
            c.exec_driver_sql("select config from projects where id=?", (p,)).scalar()
        ),
        lambda _: None,
    )
    with engine.connect() as c:
        p = c.exec_driver_sql("select id from projects").scalar()
    with TestClient(app) as client:
        base = "/api/" + p + "/reports5"
        policy = base + "/policy"
        settings = {"tls": "1.2", "scripts": "Scripts blocked", "secure": "Disabled"}
        payload = {
            "title": "Staging",
            "settings": settings,
            "site": "http://LOCALHOST:3000",
        }
        assert (
            client.post(
                policy,
                json={**payload, "title": "Bad", "settings": {"cookie": "secret"}},
            ).status_code
            == 422
        )
        saved = client.post(policy, json=payload).json()
        assert saved["counts"] == {"Unknown": 11, "Meets baseline": 1, "Review": 2}
        engine.dispose()
        assert client.get(policy).json()["records"][0]["id"] == saved["id"]
        assert client.get(policy + "/" + saved["id"]).json() == saved
        with engine.connect() as c:
            other = c.exec_driver_sql(
                "select id from projects where id!=?", (p,)
            ).scalar()
        if other:
            assert (
                client.get(
                    "/api/" + other + "/reports5/policy/" + saved["id"]
                ).status_code
                == 404
            )

        assert saved["site"] == "http://localhost:3000/"
        for invalid in [
            "file:///tmp/app",
            "http://user:password@localhost",
            "http://localhost/?token=private",
            "http://localhost/#secret",
        ]:
            assert (
                client.post(policy, json={**payload, "site": invalid}).status_code
                == 422
            )
        for site in [
            "http://localhost:3001",
            "http://[::1]:8000/app",
            "https://127.0.0.1/app",
            "http://localhost:3000/app",
        ]:
            result = client.post(policy, json={**payload, "site": site}).json()
            assert "previous" not in result
        second = client.post(
            policy,
            json={
                **payload,
                "site": saved["site"],
                "settings": {**settings, "secure": "Enabled"},
            },
        ).json()
        assert second["previous"]["id"] == saved["id"]
        assert [i["before"]["actual"] for i in second["results"] if "before" in i] == [
            "Disabled"
        ]
        engine.dispose()
        history = client.get(policy, params={"site": saved["site"]}).json()
        assert len(history["sites"]) == 5
        assert [i["id"] for i in history["records"]] == [second["id"], saved["id"]]

        from sdk.sudarshana_sdk.policy import publish, CHOICES
        from .policy_reviews import controls
        from unittest.mock import patch

        assert CHOICES == {k: v["options"] for k, v in controls.items()}
        os.environ["SUD_POLICY_DIR"] = os.environ["SUD_DB"] + ".policies"
        url = "http://localhost:4100/"

        def collect():
            return client.post(policy + "/published", json={"site": url})

        assert collect().status_code == 422
        declarations = {k: v[0] for k, v in CHOICES.items()}
        publish("other", url, declarations)
        assert collect().status_code == 422
        with patch("sdk.sudarshana_sdk.policy.time.time", return_value=1):
            publish(p, url, declarations)
        assert collect().status_code == 422
        publish(p, "http://LOCALHOST:4100", declarations)
        first = collect().json()
        assert first["counts"] == {"Meets baseline": 14}
        publish(p, url, {"tls": "1.2"})
        latest = collect().json()
        assert latest["counts"]["Unknown"] == 13
        assert latest["previous"]["id"] == first["id"]
        assert client.get(policy + "/" + latest["id"]).json() == latest

        for site in ["http://localhost:4100/", "https://[::1]:9443/app"]:
            address = client.post(policy + "/url", json={"site": site}).json()
            assert address["counts"] == {"Unknown": 14}
            assert address["site"] == site and address["source"] == "url"
            assert "previous" not in address
            assert all(item["action"] for item in address["results"])
            engine.dispose()
            assert client.get(policy + "/" + address["id"]).json() == address

        def post(path, **kw):
            return client.post(base + "/" + path, json=kw)

        assert not client.get(base + "/gate").json()["passed"]
        assert post("preview", title="Scope", selected=["foreign"]).status_code == 403
        assert post("gate", coverage=102).status_code == 422
        ctl = dict(
            title="Retention",
            ref="A",
            framework="Internal",
            edition="2026",
            state="Passed",
        )
        assert post("control", **ctl).is_error
        assert post("control", **ctl, notes="Reviewed").is_success
        d = dict(title="=SUM(1)", summary="<script>evil()</script>")
        i = post("report", **d).json()
        assert post("report", id=i, version=1, **d).is_success
        assert post("report", id=i, version=1, **d).status_code == 409

        def read(fmt):
            return post("export/" + fmt, **d).content

        assert "Retention" in PdfReader(BytesIO(read("pdf"))).pages[0].extract_text()
        assert "Retention" in str(
            [p.text for p in Document(BytesIO(read("docx"))).paragraphs]
        )
        assert load_workbook(BytesIO(read("xlsx"))).active["A2"].data_type == "s"
        assert b"<script>" not in read("html")
        assert b"\n=SUM" not in read("csv")
        assert json.loads(read("json"))["title"] == d["title"]
        assert json.loads(read("sarif"))["version"] == "2.1.0"


def test_configuration_baseline():
    from .policy_reviews import controls, compare

    settings = {k: v["options"][0] for k, v in controls.items()}
    assert compare(settings)["counts"] == {"Meets baseline": 14}
    assert compare({k: v["options"][-1] for k, v in controls.items()})["counts"] == {
        "Review": 14
    }
    settings.update(
        credentials="Restricted to trusted origins", enforcement="Report only"
    )
    review = compare(settings)
    assert review["counts"]["Review"] == 4
    assert (
        "allowlist"
        in next(r for r in review["results"] if r["key"] == "credentials")["action"]
    )
