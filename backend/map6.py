"""Traverse only HTML references whose destinations are in the same scoped archive."""

from collections import defaultdict, deque
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
import re
from fastapi import HTTPException, Query
from .assessment import permitted
from .db import engine, rows


class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.base = None

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "base" and self.base is None:
            self.base = values.get("href")
        key = {
            "a": "href",
            "area": "href",
            "link": "href",
            "img": "src",
            "script": "src",
            "iframe": "src",
        }.get(tag)
        if key and values.get(key) and len(self.refs) < 129:
            self.refs.append((tag, values[key]))


def graph(c, p, cfg, start="", depth=4, since=0, until=2**63 - 1):
    records = rows(
        c,
        """select id,method,status,scheme,host,path,mime,size,t
        from traffic where p=? and t>=? and t<? and scheme in ('http','https')
        order by t desc,rowid desc limit 5001""",
        p,
        since,
        until,
    )
    truncated = len(records) > 5000
    nodes = {}
    lookup = {}
    pages = []
    for r in records[:5000]:
        if not re.fullmatch(
            r"[a-zA-Z0-9.-]+(:[0-9]{1,5})?", r["host"]
        ) or not re.fullmatch(r"/[a-zA-Z0-9_./-]{0,511}", r["path"]):
            continue
        try:
            if not permitted(cfg, r):
                continue
        except ValueError:
            continue
        url = r["scheme"] + "://" + r["host"].lower() + r["path"]
        key = (r["method"], url)
        if key in lookup:
            continue
        if len(nodes) >= 500:
            truncated = True
            break
        ident = r["id"]
        nodes[ident] = dict(
            id=ident,
            url=url,
            method=r["method"],
            status=r["status"],
            depth=None,
            mime=r["mime"].split(";")[0],
            size=r["size"],
            t=r["t"],
        )
        lookup[key] = ident
        if r["method"] == "GET" and r["mime"].split(";")[0].lower() == "text/html":
            pages.append(ident)

    edges = []
    adj = defaultdict(list)
    truncated |= len(pages) > 100
    for src in pages[:100]:
        body = (
            c.exec_driver_sql(
                "select substr(body,1,32769) from traffic where p=? and id=?", (p, src)
            ).scalar()
            or ""
        )
        refs = References()
        try:
            refs.feed(body[:32768])
            refs.close()
            base = urljoin(nodes[src]["url"], refs.base or "")
        except (AssertionError, ValueError):
            truncated = True
            continue
        truncated |= len(body) > 32768 or len(refs.refs) > 128
        for kind, ref in refs.refs[:128]:
            try:
                link = urlsplit(urljoin(base, ref))
            except ValueError:
                continue
            if link.query or link.scheme not in ("http", "https"):
                continue
            url = link.scheme + "://" + link.netloc.lower() + (link.path or "/")
            dst = lookup.get(("GET", url))
            if dst and dst not in adj[src]:
                adj[src].append(dst)
                edges.append(dict(source=src, target=dst, kind=kind))
            if len(edges) >= 1000:
                truncated = True
                break
        if len(edges) >= 1000:
            break
    if start and start not in nodes:
        raise HTTPException(404)
    start = start or next(iter(adj), next(iter(nodes), ""))
    queue = deque()
    if start:
        nodes[start]["depth"] = 0
        queue.append(start)
    visited = 0
    while queue:
        src = queue.popleft()
        visited += 1
        level = nodes[src]["depth"]
        if level < depth:
            for dst in adj[src]:
                if nodes[dst]["depth"] is None:
                    nodes[dst]["depth"] = level + 1
                    queue.append(dst)
    return dict(
        nodes=list(nodes.values()),
        edges=edges,
        start=start,
        visited=visited,
        truncated=truncated,
    )


def install(app, project, changed):
    @app.get("/api/{p}/map6")
    def map_archive(
        p: str,
        start: str = Query("", max_length=64),
        depth: int = Query(4, ge=0, le=20),
    ):
        with engine.connect() as c:
            c.exec_driver_sql("begin")
            return graph(c, p, project(c, p), start, depth)

    @app.get("/api/{p}/map6/compare")
    def compare(p: str, split: int = Query(ge=1, le=253402300799)):
        with engine.connect() as c:
            c.exec_driver_sql("begin")
            cfg = project(c, p)
            before = graph(c, p, cfg, until=split)
            after = graph(c, p, cfg, since=split)

        def index(g):
            return {(n["method"], n["url"]): n for n in g["nodes"]}

        left, right = index(before), index(after)
        changes = []
        same = 0
        for method, url in sorted(left.keys() | right.keys()):
            a, b = left.get((method, url)), right.get((method, url))
            fields = [
                key
                for key in ("status", "mime", "size")
                if a and b and a[key] != b[key]
            ]
            if a and b and not fields:
                same += 1
                continue
            kind = "Earlier only" if not b else "Later only" if not a else "Changed"
            changes.append(
                dict(
                    method=method, url=url, kind=kind, fields=fields, before=a, after=b
                )
            )
        return dict(
            split=split,
            earlier=len(left),
            later=len(right),
            same=same,
            changes=changes,
            truncated=before["truncated"] or after["truncated"],
        )
