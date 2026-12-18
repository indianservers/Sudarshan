import os, time, json, random, math
from uuid import uuid4
from .privacy import redact
from sqlalchemy import create_engine, event

MODE = os.getenv("SUDARSHANA_MODE", "demo")
if MODE not in ("demo", "test", "production"):
    raise RuntimeError("Invalid SUDARSHANA_MODE")
default_db = "sudarshana.db" if MODE == "demo" else f"sudarshana.{MODE}.db"
if MODE == "test" and not os.getenv("SUD_DB"):
    import tempfile
    from pathlib import Path

    _temporary_store = tempfile.TemporaryDirectory(prefix="sudarshana-test-")
    default_db = str(Path(_temporary_store.name) / "test.db")
engine = create_engine("sqlite:///" + (os.getenv("SUD_DB") or default_db))


if MODE == "test" and not os.getenv("SUD_DB"):
    import atexit

    # SQLite pooled handles must close before Windows can unlink the test database.
    atexit.register(engine.dispose)


def require_lab():
    if MODE == "production":
        from fastapi import HTTPException

        raise HTTPException(403, "Lab features are disabled in production.")


@event.listens_for(engine, "connect")
def configure(c, _):
    c.execute("pragma foreign_keys=ON")
    c.execute("pragma busy_timeout=5000")


def uid():
    return str(uuid4())


def now():
    return int(time.time())


def rows(c, s, *a):
    return [dict(x) for x in c.exec_driver_sql(s, a).mappings()]


def audit(c, p, msg):
    c.exec_driver_sql("insert into audit values(?,?,?,?)", (uid(), p, now(), redact(msg)))


def insert(
    c,
    p,
    t,
    host,
    path,
    method,
    status,
    ms,
    size,
    mime,
    body,
    sid="",
    direction="",
    scheme="http",
):
    return (
        uid(),
        p,
        t,
        host,
        path,
        method,
        status,
        ms,
        size,
        mime,
        body,
        sid,
        direction,
        scheme,
        0,
        "",
    )


def init():
    with engine.begin() as c:
        from pathlib import Path
        from alembic import command
        from alembic.config import Config

        # Bind before running migrations. Unmarked legacy stores contain lab data.
        c.exec_driver_sql("BEGIN IMMEDIATE")
        tables = {
            row[0]
            for row in c.exec_driver_sql(
                "select name from sqlite_master where type='table'"
            )
        }
        if "store_mode" in tables:
            if c.exec_driver_sql("select mode from store_mode").scalar_one() != MODE:
                raise RuntimeError("Database mode mismatch")
        else:
            if tables and MODE != "demo":
                raise RuntimeError("Unmarked database requires demo mode")
            c.exec_driver_sql("create table store_mode(mode text not null)")
            c.exec_driver_sql("insert into store_mode values(?)", (MODE,))
        config = Config()
        config.set_main_option(
            "script_location", str(Path(__file__).parent / "migrations")
        )
        config.attributes["connection"] = c
        command.upgrade(config, "head")
        if (
            MODE == "production"
            or c.exec_driver_sql("select count(*) from projects").scalar()
        ):
            return
        p = uid()
        hosts = [
            "api.atlas.test",
            "shop.atlas.test",
            "auth.atlas.test",
            "cdn.atlas.test",
        ]
        config = dict(
            organization="Indian Servers Pvt. Ltd.",
            environment="Sandbox",
            rules=[
                dict(host=h, port=443, scheme="https", path="/", state="Approved")
                for h in hosts
            ],
        )
        c.exec_driver_sql(
            "insert into projects values(?,?,?,?,?,1)",
            (p, "Atlas Commerce", json.dumps(config), now() - 86400, now()),
        )
        r = random.Random(19)
        data = []
        paths = [
            "products",
            "orders",
            "cart",
            "inventory",
            "customers",
            "checkout",
            "payments",
            "categories",
            "shipping",
            "reviews",
            "offers",
            "profile",
            "regions",
            "search",
            "accounts",
            "catalog",
            "wishlist",
            "notifications",
            "settings",
            "addresses",
        ]
        for i in range(96):
            for j in range(
                int(
                    105
                    + 45 * math.sin(i * 0.21)
                    + 27 * math.cos(i * 0.48)
                    + r.randrange(55)
                )
            ):
                h = r.choices(hosts, [55, 25, 15, 5])[0]
                path = "/api/v1/" + r.choice(paths)
                method = r.choices(
                    ["GET", "POST", "PUT", "PATCH", "DELETE"], [57, 24, 10, 6, 3]
                )[0]
                status = r.choices(
                    [200, 201, 304, 401, 404, 500], [74, 9, 10, 3, 3, 1]
                )[0]
                body = (
                    json.dumps(
                        dict(
                            resource=path.split("/")[-1],
                            reference=r.randrange(10000),
                            success=status < 400,
                        )
                    )
                    if status != 304
                    else ""
                )
                data.append(
                    insert(
                        c,
                        p,
                        now() - i * 900 - r.randrange(900),
                        h,
                        path,
                        method,
                        status,
                        r.randrange(18, 340),
                        len(body),
                        "application/json",
                        body,
                        scheme="https",
                    )
                )
        for n in range(36):
            sid = uid()
            for j in range(6):
                b = json.dumps(dict(event="stock.update", quantity=n + j))
                data.append(
                    insert(
                        c,
                        p,
                        now() - n * 1800 - 10 + j,
                        hosts[0],
                        "/events",
                        "WS",
                        101,
                        0,
                        len(b),
                        "application/json",
                        b,
                        sid,
                        "Received" if j % 2 else "Sent",
                        "wss",
                    )
                )
        c.exec_driver_sql(
            "insert into traffic values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", data
        )
        for msg in [
            "Demo project created",
            "Target scope approved",
            "HTTP fixtures imported",
            "WebSocket sessions imported",
            "Demo workspace ready",
        ]:
            audit(c, p, msg)
