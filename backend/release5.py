"""Host operator controls. Never overwrite a live database or launch an update."""

from contextlib import closing
import base64, datetime, hashlib, json, os, re, shutil, sqlite3, threading, time
from pathlib import Path
import psutil
from fastapi import HTTPException
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from pydantic import BaseModel, Field, ConfigDict
from typing import Literal
from .db import engine, MODE, uid, audit

VERSION = "1.0.0-preview"
LIMIT = 256 * 1024**2
lock = threading.Lock()
MAGIC = b"SUD5\\1" + MODE.encode()


def vault():
    return Path(engine.url.database).resolve().parent / ".sudarshana-recovery" / MODE


def key():
    try:
        k = base64.b64decode(os.environ.get("SUD_BACKUP_KEY", ""), validate=True)
        if len(k) == 32:
            return k
    except ValueError:
        pass
    return None


def check(ok, status=422):
    if not ok:
        raise HTTPException(status)


def files():
    return sorted(
        [
            f
            for f in vault().glob("*.sud")
            if not f.is_symlink()
            and f.is_file()
            and re.fullmatch("[0-9a-f-]{36}\\.sud", f.name)
        ],
        key=lambda f: f.stat().st_mtime,
        reverse=True,
    )


def log(text):
    with engine.begin() as c:
        audit(c, "system", text)


def snapshot():
    with engine.connect() as c, closing(sqlite3.connect(":memory:")) as dst:
        check(
            c.exec_driver_sql("pragma page_count").scalar()
            * c.exec_driver_sql("pragma page_size").scalar()
            <= LIMIT,
            413,
        )
        c.connection.driver_connection.backup(dst)
        data = dst.serialize()
    check(len(data) <= LIMIT, 413)
    return data


class Backup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["create", "preview", "restore", "prune"]
    name: str = ""
    keep: int = Field(default=5, ge=1, le=1000)
    digest: str = ""


def recover(req):
    k = key()
    check(k, 409)
    folder = vault()
    check(not folder.is_symlink() and not folder.parent.is_symlink(), 403)
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    if req.action == "prune":
        old = files()[req.keep :]
        for f in old:
            f.unlink()
        log(f"Backup retention applied · {len(old)} removed")
        return {"removed": len(old)}
    if req.action == "create":
        f = folder / (uid() + ".sud")
        nonce = os.urandom(12)
        blob = nonce + AESGCM(k).encrypt(nonce, snapshot(), MAGIC)
        with f.open("xb") as out:
            out.write(blob)
        log("Encrypted backup created " + f.name)
        return dict(name=f.name)
    f = next((x for x in files() if x.name == req.name), None)
    check(f and 28 <= f.stat().st_size <= LIMIT + 28)
    raw = f.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    data = AESGCM(k).decrypt(raw[:12], raw[12:], MAGIC)
    with closing(sqlite3.connect(":memory:")) as db:
        db.deserialize(data)
        db.execute("pragma trusted_schema=off")
        check(db.execute("pragma integrity_check").fetchone() == ("ok",))
        check(not db.execute("pragma foreign_key_check").fetchone())
        check(db.execute("select mode from store_mode").fetchone() == (MODE,))
        schema = db.execute("select version_num from alembic_version").fetchone()[0]
        with engine.connect() as c:
            check(
                c.exec_driver_sql("select version_num from alembic_version").scalar()
                == schema,
                409,
            )
        counts = {
            t: db.execute("select count(*) from " + t).fetchone()[0]
            for t in ("projects", "traffic", "assessments", "documents")
        }
        if req.action == "restore":
            check(req.digest == digest, 409)
            db.execute("pragma secure_delete=ON")
            db.execute("delete from local_sessions")
            db.execute("delete from service_keys")
            db.execute("delete from ops_workers")
            db.commit()
            data = db.serialize()
    result = dict(schema=schema, counts=counts, digest=digest)
    if req.action == "restore":
        path = folder / ("recovered-" + uid() + ".db")
        with os.fdopen(
            os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb"
        ) as out:
            out.write(data)
        log("Recovered database staged " + path.name)
        result["database"] = path.name
    else:
        log("Verified backup " + f.name)
    return result


class Signed(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["license", "update"]
    payload: str = Field(max_length=8000)
    signature: str = Field(max_length=100)
    packageHash: str = ""


def verify(req):
    raw = req.payload.encode()
    pub = base64.b64decode(
        os.environ["SUD_" + req.kind.upper() + "_PUBLIC"], validate=True
    )
    Ed25519PublicKey.from_public_bytes(pub).verify(
        base64.b64decode(req.signature, validate=True), raw
    )
    obj = json.loads(raw)
    check(obj["kind"] == req.kind and obj["product"] == "SUDARSHANA")
    today = datetime.date.today()
    expires = datetime.date.fromisoformat(obj["expires"])
    if req.kind == "license":
        check(obj["edition"] in ["Community", "Professional", "Enterprise", "Academic"])
        grace = obj.get("graceDays", 0)
        check(
            type(grace) == int
            and 0 <= grace <= 365
            and isinstance(obj["organization"], str)
        )
        check(
            isinstance(obj["features"], list)
            and all(isinstance(x, str) for x in obj["features"])
        )
        return dict(
            edition=obj["edition"],
            organization=obj["organization"],
            features=obj["features"],
            expires=expires,
            status=(
                "Active"
                if today <= expires
                else (
                    "Grace"
                    if today <= expires + datetime.timedelta(days=grace)
                    else "Expired"
                )
            ),
        )
    check(today <= expires and re.fullmatch(r"\d+\.\d+\.\d+", obj["version"]))
    check(
        re.fullmatch("[a-f0-9]{64}", req.packageHash)
        and req.packageHash == obj["sha256"]
    )
    with engine.connect() as c:
        check(
            c.exec_driver_sql("select version_num from alembic_version").scalar()
            in list(obj["schemas"])
            and type(obj["schemas"]) == list
        )
    check(isinstance(obj["notes"], str))
    return dict(
        version=obj["version"],
        notes=obj["notes"],
        newer=tuple(map(int, obj["version"].split("."))) >= (1, 0, 0),
        sha256=req.packageHash,
    )


def install(app, project, changed):
    @app.get("/api/release5")
    def health():
        start = time.perf_counter()
        with engine.connect() as c:
            schema = c.exec_driver_sql(
                "select version_num from alembic_version"
            ).scalar()
            latency = round((time.perf_counter() - start) * 1000, 3)
            jobs = dict(
                c.exec_driver_sql(
                    "select state,count(*) from assessments group by state"
                ).fetchall()
            )
            db = (
                c.exec_driver_sql("pragma page_size").scalar()
                * c.exec_driver_sql("pragma page_count").scalar()
            )
        return dict(
            version=VERSION,
            mode=MODE,
            schema=schema,
            queryMs=latency,
            assessmentStates=jobs,
            databaseBytes=db,
            freeBytes=shutil.disk_usage(
                Path(engine.url.database).resolve().parent
            ).free,
            memoryMiB=round(psutil.Process().memory_info().rss / 2**20, 1),
            cpuPercent=psutil.cpu_percent(interval=0.1),
            backupReady=bool(key()),
            archives=[
                dict(name=x.name, time=int(x.stat().st_mtime), size=x.stat().st_size)
                for x in files()
            ],
            licenseReady=bool(os.getenv("SUD_LICENSE_PUBLIC")),
            updateReady=bool(os.getenv("SUD_UPDATE_PUBLIC")),
        )

    @app.post("/api/release5/backup")
    def backup(req: Backup):
        check(lock.acquire(False), 409)
        try:
            return recover(req)
        except HTTPException:
            raise
        except Exception:
            log("Backup operation failed")
            raise HTTPException(422) from None
        finally:
            lock.release()

    @app.post("/api/release5/verify")
    def signed(req: Signed):
        try:
            result = verify(req)
            log(req.kind + " signature verified")
            return result
        except Exception:
            raise HTTPException(422) from None
