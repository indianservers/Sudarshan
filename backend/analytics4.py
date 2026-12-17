"""Offline review only. No URLs are fetched and no model files are deserialized."""

import json, re, time, statistics, threading
from datetime import date
from collections import Counter, defaultdict
from typing import Literal
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from .assessment import permitted, digest, dump, require
from .db import engine, rows, now, uid, audit
from .chakra import RULES

gate = threading.BoundedSemaphore(1)


class Training(BaseModel):
    model_config = ConfigDict(extra="forbid")
    method: Literal["Robust", "Isolation Forest", "Local Outlier Factor", "DBSCAN"]
    features: list[Literal["ms", "size", "status", "frequency"]] = Field(
        min_length=1, max_length=4
    )
    authorized: Literal[True]


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(max_length=64)
    kind: Literal["traffic", "finding"]
    decision: Literal["Accepted for review", "Dismissed", "Patch reviewed"]


def traffic(c, p, cfg):
    result = []
    for r in rows(
        c,
        "select id,t,scheme,host,path,status,method,ms,size,mime from traffic where p=? and sid='' order by t desc,rowid desc limit 1500",
        p,
    ):
        if permitted(cfg, r):
            r["endpoint"] = (
                r["method"] + " " + r["scheme"] + "://" + r["host"] + r["path"]
            )
            result.append(r)
    return result


def summarize(data):
    groups = defaultdict(list)
    buckets = Counter((r["host"], r["t"] // 60) for r in data)
    for r in data:
        r["frequency"] = buckets[r["host"], r["t"] // 60]
        groups[r["endpoint"]].append(r)
    summary = []
    for name, g in groups.items():
        summary.append(
            dict(
                name=name,
                count=len(g),
                errors=sum(x["status"] >= 400 for x in g),
                median=statistics.median(x["ms"] for x in g),
                kind=Counter(x["mime"] for x in g).most_common(1)[0][0],
                example=g[0]["id"],
            )
        )
    return sorted(summary, key=lambda x: -x["count"])


def signatures(body, mime, metadata):
    """Transient features only. Never return response values or key names."""
    result = {}
    if body and len(body) <= 8192:
        result["body"] = digest(body)
        if "json" in mime:
            try:
                obj = json.loads(body)
                if isinstance(obj, dict) and len(obj) <= 128:
                    result["schema"] = digest(
                        {k: type(v).__name__ for k, v in obj.items()}
                    )
            except (RecursionError, ValueError):
                pass
    if metadata:
        m = json.loads(metadata)
        for x in m.get("checks", []):
            rule = x["rule"]
            if (
                re.fullmatch("H0[1-6]", rule)
                and x["state"] in ("Passed", "Observed")
                and m.get("versions", {}).get(rule)
            ):
                result[rule] = (m["versions"][rule], x["state"])
    return result


def attach_features(c, p, data):
    # Called only after scope filtering and explicit training authorization.
    by_id = {x["id"]: x for x in data}
    for start in range(0, len(data), 100):
        ids = list(by_id)[start : start + 100]
        markers = ",".join("?" for _ in ids)
        for r in rows(
            c,
            f"""select t.id, t.mime, case when length(t.body) <= 8192 then t.body end body,m.data
             from traffic t left join observation_metadata m on m.id=t.id
             where t.p=? and t.id in ({markers})""",
            p,
            *ids,
        ):
            by_id[r["id"]]["signatures"] = signatures(r["body"], r["mime"], r["data"])


def deviations(records, n):
    groups = defaultdict(lambda: defaultdict(list))
    streak = {}
    out = {}
    for i, r in enumerate(records):
        k = (r["endpoint"], r["status"], r["mime"])
        evidence = r.get("signatures", {})
        g = groups[k]
        if i < n:
            for feature, value in evidence.items():
                g[feature].append(value)
            continue
        notes = []
        for feature, value in evidence.items():
            samples = g[feature]
            if len(samples) < 5:
                continue
            if feature == "body":
                prev, count = streak.get(k, (None, 0))
                count = count + 1 if prev == value else 1
                streak[k] = (value, count)
                if count == 3 and len(set(samples)) >= 5:
                    notes.append(
                        "Three identical stored responses in a row after a diverse baseline. Check caching."
                    )
            elif len(set(samples)) == 1 and samples[0] != value:
                if feature == "schema":
                    notes.append(
                        f"JSON keys or top-level types differ from {len(samples)} stable samples"
                    )
                elif samples[0][0] == value[0]:
                    notes.append(
                        f"{feature} header check changed from {samples[0][1]} to {value[1]} after {len(samples)} stable samples"
                    )
        if "body" not in evidence:
            streak.pop(k, None)
        if notes:
            out[r["id"]] = notes
    return out


def fit(data, config):
    import numpy as np
    import pandas as pd
    from sklearn.preprocessing import RobustScaler
    from threadpoolctl import threadpool_limits

    start = time.perf_counter()
    require(len(data) >= 40)
    cutoff = len(data) - int(len(data) * 0.75)
    summarize(data[:cutoff])
    summarize(data[cutoff:])
    features = list(dict.fromkeys(config.features))
    frame = pd.DataFrame(data[::-1])
    n = int(len(frame) * 0.75)
    x = frame[features].to_numpy(dtype=float)
    base = x[:n]
    q1, med, q3 = np.quantile(base, [0.25, 0.5, 0.75], axis=0)
    mad = np.median(abs(base - med), axis=0)
    width = np.maximum.reduce([4.45 * mad, 2 * (q3 - q1), np.ones_like(mad)])
    scaler = RobustScaler().fit(base)
    norm = scaler.transform(x)
    flags = np.zeros(len(frame) - n, dtype=bool)
    with threadpool_limits(limits=1):
        if config.method == "Isolation Forest":
            from sklearn.ensemble import IsolationForest

            flags = (
                IsolationForest(
                    n_estimators=60, random_state=14, n_jobs=1, contamination=0.03
                )
                .fit(norm[:n])
                .predict(norm[n:])
                == -1
            )
        elif config.method == "Local Outlier Factor":
            from sklearn.neighbors import LocalOutlierFactor

            flags = (
                LocalOutlierFactor(novelty=True, n_jobs=1)
                .fit(norm[:n])
                .predict(norm[n:])
                == -1
            )
        elif config.method == "DBSCAN":
            from sklearn.cluster import DBSCAN

            cores = DBSCAN(eps=0.7, min_samples=5, n_jobs=1).fit(norm[:n]).components_
            require(len(cores) > 0, 422)
            flags = [np.linalg.norm(cores - z, axis=1).min() > 0.7 for z in norm[n:]]
    seen = set(frame.iloc[:n]["mime"])
    extra = deviations(data[::-1], n)
    observations = []
    for i, flag in enumerate(flags, n):
        reasons = [
            f"{k} {x[i,j]:g} outside median {med[j]:g} ± {width[j]:.2f}"
            for j, k in enumerate(features)
            if abs(x[i, j] - med[j]) > width[j]
        ]
        reasons.extend(extra.get(frame.iloc[i]["id"], []))
        if flag:
            reasons.append(config.method + " marked this sample as an outlier")
        if frame.iloc[i]["mime"] not in seen:
            reasons.append("MIME absent in training window")
        if reasons:
            observations.append((frame.iloc[i]["id"], " · ".join(reasons)))
    baseline = {
        k: dict(
            median=float(med[j]),
            MAD=float(mad[j]),
            IQR=float(q3[j] - q1[j]),
            radius=float(width[j]),
        )
        for j, k in enumerate(features)
    }
    return (
        baseline,
        observations,
        dict(
            trained=n,
            evaluated=len(flags),
            alerts=len(observations),
            duration=round((time.perf_counter() - start) * 1000, 1),
        ),
    )


def findings(c, p, cfg):
    result = []
    rules = {x["id"]: x for x in RULES}
    for row in rows(
        c,
        "select id,data from documents where p=? and kind='finding' order by t desc limit 500",
        p,
    ):
        d = json.loads(row["data"])
        if not d.get("assessmentFinding") or d.get("mergedInto"):
            continue
        d["scheme"] = d["endpoint"].split(":")[0]
        if not permitted(cfg, d):
            continue
        rule = rules.get(d["rule"], {})
        result.append(
            dict(
                id=row["id"],
                title=rule.get("name", "Custom requirement"),
                reason=rule.get("description", "Check the saved rule version."),
                fix=rule.get("remediation", "Consult the project reviewer."),
                **{
                    k: d.get(k)
                    for k in (
                        "rule",
                        "status",
                        "endpoint",
                        "method",
                        "severity",
                        "confidence",
                        "links",
                        "count",
                        "synthetic",
                    )
                },
            )
        )
    return result


def query(q):
    q = q.lower()
    if "certificat" in q:
        return ("Unavailable", None)
    if "assessment" in q and "compare" in q:
        return ("Compare assessments", None)
    if "unassessed" in q or "not been assessed" in q:
        return ("Unassessed", None)
    if "without" in q and "evidence" in q:
        return ("No evidence", None)
    if "recurr" in q:
        return ("Recurring", None)
    if "remediat" in q:
        return ("Open", None)
    if "json" in q:
        return ("JSON", None)
    m = re.search(r"\b[1-5]\d\d\b", q)
    if m:
        return ("HTTP status", int(m[0]))
    if "finding" in q or "confirmed" in q:
        return (
            "Findings",
            next(
                (x for x in ["Critical", "High", "Medium", "Low"] if x.lower() in q),
                None,
            ),
        )
    return ("Unsupported", None)


def install(app, project, changed):
    def context(c, p):
        from . import providers4

        cfg = project(c, p)
        require(not cfg.get("archived") and providers4.options(c, p), 403)
        return cfg

    @app.get("/api/{p}/analytics")
    def overview(p: str, model: str = ""):
        with engine.connect() as c:
            cfg = context(c, p)
            data = traffic(c, p, cfg)
            index = {x["id"]: x for x in data}
            models = rows(
                c,
                "select m.id,m.t,m.config,m.metrics,b.data from anomaly_models m join anomaly_baselines b on m.id=b.model where m.p=? and scope=? order by m.rowid desc limit 10",
                p,
                digest([cfg["rules"], date.today().isoformat()]),
            )
            for m in models:
                for k in ("config", "metrics", "data"):
                    m[k] = json.loads(m[k])
            choice = model or (models[0]["id"] if models else "")
            require(not choice or choice in [m["id"] for m in models], 404)
            obs = [
                dict(index[o["source"]], reason=o["reason"])
                for o in rows(
                    c,
                    "select source,reason from anomaly_observations where p=? and model=?",
                    p,
                    choice,
                )
                if o["source"] in index
            ]
            fs = findings(c, p, cfg)
            ids = set(index) | {x["id"] for x in fs}
            reviews = {
                r["source"]: r["decision"]
                for r in rows(
                    c,
                    "select source,decision from analytics_reviews where p=? order by rowid",
                    p,
                )
                if r["source"] in ids
            }
            return dict(
                groups=summarize(data),
                samples=len(data),
                models=models,
                observations=obs,
                findings=fs,
                reviews=reviews,
            )

    @app.post("/api/{p}/analytics/train")
    def train(p: str, config: Training):
        require(gate.acquire(False), 429)
        try:
            with engine.connect() as c:
                cfg = context(c, p)
                data = traffic(c, p, cfg)
                attach_features(c, p, data)
            scope = digest([cfg["rules"], date.today().isoformat()])
            base, obs, metrics = fit(data, config)
            i = uid()
            with engine.begin() as c:
                c.exec_driver_sql("begin immediate")
                require(
                    scope == digest([context(c, p)["rules"], date.today().isoformat()]),
                    409,
                )
                require(
                    [x["id"] for x in data] == [x["id"] for x in traffic(c, p, cfg)],
                    409,
                )
                c.exec_driver_sql(
                    "insert into anomaly_models values(?,?,?,?,?,?)",
                    (i, p, now(), config.model_dump_json(), scope, dump(metrics)),
                )
                c.exec_driver_sql(
                    "insert into anomaly_baselines values(?,?,?,?,?)",
                    (uid(), p, now(), i, dump(base)),
                )
                if obs:
                    c.exec_driver_sql(
                        "insert into anomaly_observations values(?,?,?,?,?,?)",
                        [(uid(), p, now(), i, k, v) for k, v in obs],
                    )
                audit(c, p, "Authorized offline training · " + config.method)
            changed(p)
            return i
        finally:
            gate.release()

    @app.delete("/api/{p}/analytics/models")
    def reset(p: str):
        with engine.begin() as c:
            project(c, p)
            c.exec_driver_sql("delete from anomaly_models where p=?", (p,))
            audit(c, p, "Anomaly snapshots reset")
        changed(p)
        return True

    @app.post("/api/{p}/analytics/review")
    def review(p: str, d: Decision):
        with engine.begin() as c:
            cfg = context(c, p)
            require(
                any(
                    x["id"] == d.source
                    for x in (traffic if d.kind == "traffic" else findings)(c, p, cfg)
                ),
                404,
            )
            c.exec_driver_sql(
                "insert into analytics_reviews values(?,?,?,?,?,?)",
                (uid(), p, now(), d.source, d.decision, d.kind),
            )
            audit(c, p, "Suggestion · " + d.decision + " · " + d.source)
        changed(p)
        return True

    @app.post("/api/{p}/analytics/search")
    def search(p: str, body: Search):
        start = time.perf_counter()
        op, arg = query(body.q)
        with engine.connect() as c:
            cfg = context(c, p)
            result = []
            if op in ("Compare assessments", "Unassessed"):
                ids = set()
                runs = rows(
                    c,
                    "select id,state,t from assessments where p=? order by rowid desc limit 50",
                    p,
                )
                for run in runs[:2] if op == "Compare assessments" else runs:
                    resources = [
                        json.loads(x["data"])
                        for x in rows(
                            c,
                            "select data from assessed_resources where p=? and run=? limit 100",
                            p,
                            run["id"],
                        )
                    ]
                    valid = [r for r in resources if permitted(cfg, r)]
                    ids.update(
                        (r["scheme"], r["host"], r["path"], r["method"]) for r in valid
                    )
                    if op == "Compare assessments":
                        result.append(
                            dict(
                                **run,
                                endpoints=len(valid),
                                observed=sum(
                                    x["state"] == "Observed"
                                    for r in valid
                                    for x in r["checks"]
                                ),
                            )
                        )
                if op == "Unassessed":
                    result = [
                        r
                        for r in traffic(c, p, cfg)
                        if (r["scheme"], r["host"], r["path"], r["method"]) not in ids
                    ]
            elif op in ("JSON", "HTTP status"):
                result = [
                    r
                    for r in traffic(c, p, cfg)
                    if ("json" in r["mime"] if op == "JSON" else r["status"] == arg)
                ]
            elif op in ("Findings", "Open", "Recurring", "No evidence"):
                for f in findings(c, p, cfg):
                    if {
                        "Open": f["status"] not in ("Resolved", "False Positive"),
                        "Recurring": f["count"] > 1,
                        "No evidence": not f["links"],
                        "Findings": (not arg or f["severity"] == arg)
                        and (
                            "confirmed" not in body.q.lower()
                            or f["status"] == "Confirmed"
                        ),
                    }[op]:
                        result.append(f)
            return dict(
                operation=op,
                filter=arg,
                total=len(result),
                items=result[:50],
                elapsed=round((time.perf_counter() - start) * 1000, 2),
            )


class Search(BaseModel):
    model_config = ConfigDict(extra="forbid")
    q: str = Field(min_length=1, max_length=160)
