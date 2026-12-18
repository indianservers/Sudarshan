"""Authenticated daily tools. Never fetch a submitted URL."""

import asyncio
import ipaddress
import json
import re
from urllib.parse import urlsplit
import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field
from typing import Literal

router = APIRouter()


class Lookup(BaseModel):
    tool: Literal[7, 8, 9, 24, 25]
    value: str = Field(min_length=1, max_length=4096)
    mode: str = ""


async def read(client, url, *, feed=False, missing=False):
    async with client.stream("GET", url) as response:
        if missing and response.status_code == 404:
            return None
        response.raise_for_status()
        buf = bytearray()
        async for chunk in response.aiter_bytes():
            buf.extend(chunk)
            if len(buf) > 4000000:
                raise ValueError()
        return buf.decode() if feed else json.loads(buf)


async def resolve(c, q):
    v = q.value.strip()
    if q.tool in (7, 8):
        v = v.lower()
        if len(v) > 253 or not re.fullmatch(
            r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", v
        ):
            return {"error": "Enter a valid managed domain."}
        if q.tool == 7:
            if q.mode not in ("A", "AAAA", "TXT", "MX", "NS", "CNAME", "SOA"):
                return {"error": "Choose a DNS record type."}
            data = await read(c, f"https://dns.google/resolve?name={v}&type={q.mode}")
            return {
                "source": "Google Public DNS",
                "status": data["Status"],
                "answers": data.get("Answer", []),
                "authority": data.get("Authority", []),
            }
        bootstrap = await read(c, "https://data.iana.org/rdap/dns.json")
        base = next(
            (
                u
                for zones, urls in bootstrap["services"]
                if v.split(".")[-1] in zones
                for u in urls
                if u.startswith("https://")
            ),
            None,
        )
        if not base:
            return {"error": "No HTTPS registration service for this suffix."}
        data = await read(c, base.rstrip("/") + "/domain/" + v, missing=True)
        if data is None:
            return {
                "source": "RDAP",
                "result": "No registry record for this name. Try the registered domain.",
            }
        return {
            "source": "RDAP • " + urlsplit(base).hostname,
            "domain": data["ldhName"],
            "status": data.get("status"),
            "events": data.get("events"),
            "nameservers": [n.get("ldhName") for n in data.get("nameservers", [])],
            "registrars": [
                e.get("vcardArray", [])
                for e in data.get("entities", [])
                if "registrar" in e.get("roles", [])
            ],
        }
    if q.tool == 9:
        addr = ipaddress.ip_address(v)
        if not addr.is_global or addr.is_multicast or "%" in v:
            return {"result": "Non-public address • no external query"}
        data = await read(c, f"https://ipinfo.io/{addr}/json")
        return {
            "source": "IPinfo",
            "ip": data["ip"],
            **{
                k: data.get(k)
                for k in ("org", "country", "region", "city", "loc", "timezone")
            },
        }
    if q.tool == 24:
        url = urlsplit(v)
        if (
            url.scheme not in ("https", "http")
            or not url.hostname
            or url.username is not None
        ):
            return {"error": "Enter an HTTP(S) URL without credentials."}
        data = await read(
            c,
            "https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt",
            feed=True,
        )

        def normalized(u):
            p = urlsplit(u)
            return (p.scheme, p.netloc.lower(), p.path or "/", p.query)

        entries = [
            line.strip()
            for line in data.splitlines()
            if line.startswith(("http://", "https://"))
        ]
        if not entries:
            raise ValueError()
        target = normalized(v)
        return {
            "source": "OpenPhish public feed",
            "listed": any(normalized(u) == target for u in entries),
            "coverage": "Exact URL excluding fragment. Absence does not establish safety.",
        }
    alg = {32: "md5", 40: "sha1", 64: "sha256"}.get(len(v))
    if not alg or not re.fullmatch("[0-9a-fA-F]+", v):
        return {"error": "Expected MD5, SHA-1 or SHA-256."}
    data = await read(
        c, f"https://hashlookup.circl.lu/lookup/{alg}/{v.lower()}", missing=True
    )
    return {
        "source": "CIRCL hashlookup",
        "known": data is not None,
        "coverage": "Known-file database. A match or absence alone does not establish safety.",
        "record": data,
    }


@router.post("/api/daily/lookup")
async def lookup(q: Lookup):
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
            return await asyncio.wait_for(resolve(client, q), 12)
    except httpx.HTTPStatusError as e:
        return {
            "error": f"Provider returned HTTP {e.response.status_code}. Try again later."
        }
    except (
        httpx.HTTPError,
        TimeoutError,
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        return {
            "error": "Provider unavailable or invalid response. Check the input and retry."
        }
