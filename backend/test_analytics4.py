import pytest


def test_allowlisted():
    from .analytics4 import query

    assert query("drop table users")[0] == "Unsupported"
    assert query("find responses with status code 500") == ("HTTP status", 500)
    assert query("show confirmed high severity findings") == ("Findings", "High")


@pytest.mark.parametrize(
    "method", ["Robust", "Isolation Forest", "Local Outlier Factor", "DBSCAN"]
)
def test_numeric(method):
    from .analytics4 import fit, Training

    records = [
        dict(
            host="lab",
            endpoint="lab",
            status=200,
            ms=10000 if i == 0 else i % 4 + 25,
            t=i,
            id=str(i),
            size=512,
            mime="text/html",
        )
        for i in range(80)
    ]
    b, o, m = fit(
        records, Training(method=method, authorized=True, features=["ms", "size"])
    )
    assert (
        m["evaluated"] == 20
        and b["size"]["median"] == 512
        and any(k == "0" for k, _ in o)
    )
    print(method, m)


def test_scoped_search(tmp_path):
    import subprocess, sys, os

    subprocess.run(
        [
            sys.executable,
            "-c",
            """
from fastapi.testclient import TestClient
from backend.main import app,origin,key
with TestClient(app,base_url=origin,headers={"Authorization":"Bearer "+key}) as api:
    p=api.get("/api/projects").json()[0]["id"]
    root="/api/"+p+"/analytics"
    assert api.get(root).json()["samples"]==1500
    assert api.post(root+"/search",json={"q":"Show JSON endpoints"}).json()["total"]>0
    b=api.post("/api/projects",json={"name":"Other"}).json()
    assert api.post("/api/"+b+"/analytics/search",json={"q":"Show JSON endpoints"}).json()["total"]==0
    assert api.post(root+"/train",json={"method":"Robust","features":["ms"],"authorized":False}).status_code==422
    assert api.post(root+"/review",json={"source":"unknown","kind":"finding","decision":"Dismissed"}).status_code==404
""",
        ],
        env={
            **os.environ,
            "SUD_DB": str(tmp_path / "analytics.db"),
            "SUDARSHANA_MODE": "test",
        },
        check=True,
        timeout=35,
    )


def test_content_deviations():
    import json
    from .analytics4 import deviations, signatures

    def record(i, value, state, version="1"):
        m = json.dumps(
            dict(versions={"H03": version}, checks=[dict(rule="H03", state=state)])
        )
        return dict(
            id=i,
            endpoint="lab",
            status=200,
            mime="application/json",
            signatures=signatures(
                json.dumps({"privateKey": value}), "application/json", m
            ),
        )

    baseline = [record(i, i, "Passed") for i in range(6)]
    holdout = [record(i, "do-not-output", "Observed") for i in range(6, 9)]
    alerts = deviations(baseline + holdout, 6)
    assert any("identical" in s for s in alerts[8])
    assert any("H03" in s for s in alerts[6])
    assert any("JSON keys" in s for s in alerts[6])
    assert "privateKey" not in str(alerts) and "do-not-output" not in str(holdout)
    assert not deviations(baseline + [record(9, 9, "Observed", "2")], 6)
    assert not signatures("x" * 8193, "application/json", None)
    assert not deviations(baseline[:4] + holdout, 4)
