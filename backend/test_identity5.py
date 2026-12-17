import sys, subprocess, os


def test_identity(tmp_path):
    subprocess.run(
        [sys.executable, "-m", "backend.test_identity5"],
        env={
            **os.environ,
            "SUD_DB": str(tmp_path / "tenant.db"),
            "SUDARSHANA_MODE": "test",
        },
        check=True,
        timeout=40,
    )


if __name__ == "__main__":
    from .main import TestClient, app, origin, key
    from .db import engine, now, uid
    from .identity5 import rules
    import json

    def auth(token):
        return {"Authorization": "Bearer " + token}

    with TestClient(app, base_url=origin, headers=auth(key)) as root:
        v = "/api/v1/"
        project = root.get("/api/projects").json()[0]
        p = project["id"]
        other = root.post("/api/projects", json={"name": "Independent"}).json()
        for ident, org in [(p, "A"), (other, "B")]:
            assert root.post(
                v + "spaces",
                json=dict(org=org, unit="Services", workspace="Cloud", p=ident),
            ).is_success
        admin = lambda: root.get(v + "admin").json()
        credentials = dict(login="analyst", password="Test access only!")
        assert root.post(
            v + "members",
            json=dict(
                **credentials, org=admin()["orgs"][0]["id"], role="Developer", team="UI"
            ),
        ).is_success
        with engine.begin() as c:
            finding = uid()
            d = dict(
                assessmentFinding=True,
                links=["ref"],
                severity="Low",
                rule=next(iter(rules)),
                endpoint="https://" + project["rules"][0]["host"] + "/",
                status="Open",
                synthetic=True,
            )
            c.exec_driver_sql(
                "insert into documents values(?,?,?,?,?,?)",
                (finding, p, now(), "finding", "Example", json.dumps(d)),
            )

        def login():
            return auth(
                root.post(
                    v + "login", json=credentials, headers={"Authorization": ""}
                ).json()["token"]
            )

        scoped = "/api/" + p + "/search8"
        assert root.get(scoped + "?source=Findings").json()["items"][0]["id"] == finding
        assert (
            root.get("/api/" + other + "/search8?source=Findings").json()["items"] == []
        )
        first = root.get(scoped + "?source=HTTP").json()
        assert first["items"] and first["before"]
        second = root.get(scoped + "?source=HTTP&before=" + str(first["before"])).json()
        assert not {x["id"] for x in first["items"]}.intersection(
            x["id"] for x in second["items"]
        )
        ident = first["items"][0]["id"]
        assert root.get(scoped + "/record/" + ident).is_success
        assert root.get("/api/" + other + "/search8/record/" + ident).status_code == 404
        member = login()
        assert root.get(v + "me", headers=member).json()["permissions"] == ["comment"]
        base = v + "projects/" + p + "/"
        for route in (
            "/api/projects",
            scoped + "?source=HTTP",
            v + "admin",
            "/api/" + p + "/reports5",
            "/api/" + other + "/ops5/academy",
            v + "projects/" + other + "/findings",
            "/api/release5",
        ):
            assert root.get(route, headers=member).status_code == 403, route
        assert root.get("/api/" + p + "/ops5/academy", headers=member).is_success
        assert root.get(base + "findings", headers=member).json()["total"] == 1

        def post(action):
            return root.post(
                base + "cases",
                headers=member,
                json=dict(action=action, finding=finding, note="Check", version=0),
            )

        assert post("review").status_code == 403
        assert post("comment").is_success
        assert post("comment").status_code == 409
        assert (
            root.get(base + "findings", headers=member).json()["items"][0]["events"][0][
                "author"
            ]
            == "analyst"
        )
        service = auth(
            root.post(v + "keys", json=dict(p=p, name="Reader")).json()["token"]
        )
        assert len(root.get(v + "projects", headers=service).json()) == 1
        assert (
            "events"
            not in root.get(base + "findings", headers=service).json()["items"][0]
        )
        assert root.post(base + "cases", headers=service, json={}).status_code == 403
        assert root.delete(v + "keys/" + admin()["keys"][0]["id"]).is_success
        assert root.get(base + "findings", headers=service).status_code == 401
        space = root.get(v + "projects", headers=member).json()[0]["space"]
        assert root.post(v + "archive/" + space + "?archived=true").is_success
        assert root.get(base + "findings", headers=member).status_code == 403
        assert root.post(
            v + "access",
            json=dict(id=admin()["members"][0]["id"], role="Developer", active=False),
        ).is_success
        assert root.get(v + "me", headers=member).status_code == 401
        assert root.get(v + "openapi.json").is_success
        assert "password" not in root.post(v + "login", json={"password": "bad"}).text
