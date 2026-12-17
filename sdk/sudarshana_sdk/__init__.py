"""Contract and test helper for metadata-only extensions. Never loads plugins."""

from dataclasses import dataclass
from typing import Protocol, Literal
import hashlib, json, re


@dataclass(frozen=True)
class Event:
    kind: Literal["http", "project", "assessment", "observation", "finding", "report"]
    project: str
    counts: tuple[tuple[str, int], ...]


@dataclass(frozen=True)
class Result:
    counts: tuple[tuple[str, int], ...]
    error: str = ""


class Extension(Protocol):
    def enable(self, config: dict): ...
    def handle(self, event: Event) -> Result: ...
    def disable(self): ...
    def log(self, message: str): ...


def validate(manifest):
    if (
        set(manifest)
        != {
            "name",
            "category",
            "permission",
            "version",
            "sdk",
            "description",
            "author",
            "license",
            "source",
        }
        or not all(isinstance(v, str) and 0 < len(v) <= 180 for v in manifest.values())
        or manifest["sdk"] != "1"
        or manifest["permission"] not in {"traffic.summary", "finding.summary"}
        or not re.fullmatch(r"\d+\.\d+\.\d+", manifest["version"])
    ):
        raise ValueError("Unsupported manifest")
    return hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()


def check_result(value: Result):
    if (
        len(value.counts) > 32
        or len(value.error) > 256
        or any(
            not re.fullmatch("[a-zA-Z0-9_-]{1,32}", k) or type(v) != int or v < 0
            for k, v in value.counts
        )
    ):
        raise ValueError("Invalid extension result")
    return value
