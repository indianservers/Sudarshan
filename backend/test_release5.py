import os, sys, subprocess, tempfile


def test_recovery(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_release5"],
        env={
            **os.environ,
            "SUDARSHANA_MODE": "test",
            "SUD_DB": str(tmp_path / "source.db"),
        },
        check=True,
    )


if __name__ == "__main__":
    from .release5 import *
    from .db import init
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    init()
    app = FastAPI()
    install(app, None, None)
    os.environ["SUD_BACKUP_KEY"] = base64.b64encode(os.urandom(32)).decode()
    with TestClient(app) as client:

        def post(action, **kw):
            return client.post("/api/release5/backup", json=dict(action=action, **kw))

        with engine.begin() as c:
            c.exec_driver_sql(
                "insert into ops_workers(id,t,p) select 'test',1,id from projects limit 1"
            )
            for t in ("service_keys", "local_sessions"):
                c.exec_driver_sql(f"insert into {t}(id,t) values ('test',1)")
        f = post("create").json()["name"]
        assert post("preview", name="../" + f).status_code == 422
        info = post("preview", name=f).json()
        assert post("restore", name=f, digest="wrong").status_code == 409
        recovered = post("restore", name=f, digest=info["digest"]).json()["database"]
        with sqlite3.connect(vault() / recovered) as restored:
            for t in ("service_keys", "local_sessions", "ops_workers"):
                assert restored.execute(f"select count(*) from {t}").fetchone()[0] == 0
            assert (
                restored.execute("select count(*) from traffic").fetchone()[0]
                == info["counts"]["traffic"]
                > 0
            )
        restored.close()
        (vault() / f).write_bytes(b"X" * 60)
        assert post("preview", name=f).status_code == 422
        post("create")
        assert post("prune", keep=1).json() == {"removed": 1}
        for kind in ["update", "license"]:
            priv = Ed25519PrivateKey.generate()
            os.environ["SUD_" + kind.upper() + "_PUBLIC"] = base64.b64encode(
                priv.public_key().public_bytes_raw()
            ).decode()
            digest = hashlib.sha256(b"test").hexdigest()
            payload = json.dumps(
                dict(
                    product="SUDARSHANA",
                    kind=kind,
                    organization="test",
                    features=[],
                    edition="Academic",
                    expires="2099-12-31",
                    notes="test",
                    version="1.1.0",
                    schemas=[client.get("/api/release5").json()["schema"]],
                    sha256=digest,
                )
            )
            body = dict(
                kind=kind,
                payload=payload,
                signature=base64.b64encode(priv.sign(payload.encode())).decode(),
                packageHash=digest,
            )
            assert client.post("/api/release5/verify", json=body).is_success
            body["payload"] += " "
            assert client.post("/api/release5/verify", json=body).status_code == 422
    engine.dispose()
