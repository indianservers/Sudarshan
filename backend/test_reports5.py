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
