"""Produce a preview archive from reviewed sources and a fresh UI build."""

import csv
import hashlib
import json
from importlib import metadata
from pathlib import Path
import re
import zipfile

root = Path(__file__).resolve().parents[1]
inventory = root / "docs/inventory"
output = root / "releases"
version = "1.0.0-preview"


def components():
    for line in (
        (root / "requirements.txt").read_text(encoding="utf-8-sig").splitlines()
    ):
        if not line.strip() or line.startswith("#"):
            continue
        name, pinned = line.strip().split("==")
        d = metadata.distribution(name)
        if d.version != pinned:
            raise ValueError(f"Expected {line}, found {d.version}")
        license = (
            d.metadata.get("License-Expression") or d.metadata.get("License") or ""
        )
        if len(license) > 100 or "\n" in license:
            license = "Review distribution license text"
        yield ("pypi", name, pinned, license or "Review needed")
    lock = json.loads(
        (root / "frontend/package-lock.json").read_text(encoding="utf-8-sig")
    )
    for path, value in lock["packages"].items():
        if path:
            yield (
                "npm",
                value.get("name", path.split("node_modules/")[-1]),
                value["version"],
                value.get("license") or "Review needed",
            )


def inventory_files():
    inventory.mkdir(parents=True, exist_ok=True)
    parts = sorted(set(components()))
    notices = {}

    def add_notice(path, package):
        if path.is_file():
            body = path.read_text(encoding="utf8", errors="replace").strip()
            if body:
                notices.setdefault(body, set()).add(package)

    for ecosystem, name, v, _ in parts:
        if ecosystem == "pypi":
            d = metadata.distribution(name)
            for f in d.files or []:
                if re.match(
                    r"^(licen[cs]e|notice|copying)", f.name, re.I
                ) and ".dist-info/" in str(f):
                    add_notice(Path(d.locate_file(f)), name + " " + v)
    lock = json.loads((root / "frontend/package-lock.json").read_text(encoding="utf8"))
    modules = (root / "frontend/node_modules").resolve()
    for path, info in lock["packages"].items():
        folder = (root / "frontend" / path).resolve()
        if not path or not folder.is_relative_to(modules) or not folder.is_dir():
            continue
        for f in folder.iterdir():
            if not f.is_symlink() and re.match(
                r"^(licen[cs]e|notice|copying|ofl)([.-]|$)", f.name, re.I
            ):
                add_notice(f, path.split("node_modules/")[-1] + " " + info["version"])
    (inventory / "THIRD_PARTY_NOTICES.txt").write_text(
        "Local dependency notices. Partial collection from installed packages. See licenses.csv for review.\n"
        + "".join(
            "\n----\n" + ", ".join(sorted(names)) + "\n\n" + body + "\n"
            for body, names in sorted(notices.items())
        ),
        encoding="utf8",
        newline="\n",
    )
    with (inventory / "licenses.csv").open("w", encoding="utf8", newline="") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(["ecosystem", "package", "version", "declared license"])
        writer.writerows(parts)
    sbom = {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "version": 1,
        "metadata": {
            "component": {
                "type": "application",
                "name": "SUDARSHANA",
                "version": version,
            }
        },
        "components": [
            {
                "type": "library",
                "name": name,
                "version": v,
                "purl": f"pkg:{ecosystem}/{name.replace('@','%40')}@{v}",
            }
            for ecosystem, name, v, _ in parts
        ],
    }
    (inventory / "sbom.cdx.json").write_text(
        json.dumps(sbom, indent=2) + "\n", encoding="utf8", newline="\n"
    )


def sources():
    for name in [
        "README.md",
        "requirements.txt",
        "Dockerfile",
        "docker-compose.yml",
        ".dockerignore",
        "frontend/index.html",
        "frontend/vite.config.mjs",
        "frontend/package.json",
        "frontend/package-lock.json",
        "frontend/tsconfig.json",
        "frontend/public/mark.svg",
        "sdk/pyproject.toml",
        "scripts/Install.cmd",
        "scripts/install.sh",
        "scripts/install5.py",
        "scripts/package5.py",
        "docs/inventory/licenses.csv",
        "docs/inventory/THIRD_PARTY_NOTICES.txt",
        "docs/inventory/sbom.cdx.json",
    ]:
        yield root / name
    for directory, extensions in {
        "backend": (".py",),
        "sdk": (".py", ".mts", ".mjs"),
        "scripts": (".py",),
        "test-lab": (".py",),
        "frontend/src": (".ts", ".tsx", ".css"),
        "frontend/dist": (".html", ".js", ".css", ".woff2", ".svg"),
        "docs": (".md",),
    }.items():
        for p in (root / directory).rglob("*"):
            if (
                p.is_file()
                and p.suffix in extensions
                and not any(
                    x.startswith(".") or x == "__pycache__"
                    for x in p.relative_to(root).parts
                )
            ):
                yield p
    yield from (root / "frontend").glob("*.cjs")
    yield from (root / "docs").rglob("*.png")
    for p in root.glob("*.md"):
        if re.fullmatch(r"[A-Z0-9_]+\.md", p.name):
            yield p


def main():
    if not (root / "frontend/dist/index.html").is_file():
        raise RuntimeError("Build the frontend first")
    inventory_files()
    output.mkdir(exist_ok=True)
    dest = output / f"Sudarshana-{version}.zip"
    sums = []
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for p in sorted(set(sources())):
            if p.resolve() != p or not p.is_file():
                raise ValueError(p)
            name = p.relative_to(root).as_posix()
            data = p.read_bytes()
            sums.append(f"{hashlib.sha256(data).hexdigest()}  {name}\n")
            archive.writestr(
                zipfile.ZipInfo(name), data, compress_type=zipfile.ZIP_DEFLATED
            )
        archive.writestr(
            zipfile.ZipInfo("SHA256SUMS"),
            "".join(sums),
            compress_type=zipfile.ZIP_DEFLATED,
        )
    with zipfile.ZipFile(dest) as archive:
        if archive.testzip():
            raise ValueError("Archive CRC failed")
    digest = hashlib.sha256(dest.read_bytes()).hexdigest()
    dest.with_suffix(".zip.sha256").write_text(
        f"{digest}  {dest.name}\n", encoding="ascii"
    )
    print(dest, len(sums), "files", digest)


if __name__ == "__main__":
    main()
