"""Side-by-side source installer. Never modify existing installs or host services."""

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

SMOKE = """
from backend.main import app, key, origin
from fastapi.testclient import TestClient
with TestClient(app, base_url=origin, headers={"Authorization":"Bearer "+key}) as client:
    for path in ("/", "/api/bootstrap", "/api/release5"):
        r=client.get(path)
        if r.status_code != 200: raise RuntimeError((path,r.status_code))
    print("Installed UI, bootstrap and diagnostics passed")
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--destination", type=Path, required=True)
    parser.add_argument("--smoke", action="store_true")
    parser.add_argument("--use-current-python", action="store_true")
    args = parser.parse_args()
    src = Path(__file__).resolve().parents[1]
    dst = args.destination.expanduser().resolve()
    dirs = ("backend", "frontend/dist", "sdk", "test-lab")
    if sys.version_info < (3, 13):
        parser.error("Use Python 3.13 or later with compatible binary wheels")
    if not (src / "frontend/dist/index.html").is_file():
        parser.error("Build frontend first (npm ci then npm run build)")
    if dst.exists() or any(dst.is_relative_to(src / d) for d in dirs):
        parser.error("Choose a new directory outside the application components")
    dst.mkdir(mode=0o700, parents=True)
    for folder in dirs:
        shutil.copytree(
            src / folder,
            dst / folder,
            ignore=shutil.ignore_patterns(
                "__pycache__",
                "*.db*",
                "*.log",
                ".env*",
                ".sudarshana-recovery",
                "*.key",
                "*.pem",
            ),
        )
    shutil.copyfile(src / "requirements.txt", dst / "requirements.txt")
    python = sys.executable
    if not args.use_current_python:
        subprocess.run([python, "-m", "venv", ".venv"], cwd=dst, check=True)
        python = str(
            dst / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        )
        subprocess.run(
            [
                python,
                "-m",
                "pip",
                "install",
                "--only-binary=:all:",
                "-r",
                "requirements.txt",
            ],
            cwd=dst,
            check=True,
        )
    (dst / "launch.py").write_text(
        "import os, pathlib, subprocess\n"
        "os.chdir(pathlib.Path(__file__).resolve().parent)\n"
        "os.environ.setdefault('SUDARSHANA_MODE','production')\n"
        f"raise SystemExit(subprocess.call([{python!r},'-m','backend.main']))\n",
        encoding="utf8",
    )
    (dst / "Start.cmd").write_bytes(b'@echo off\r\npython "%~dp0launch.py"\r\n')
    (dst / "start.sh").write_bytes(
        b'#!/bin/sh\nexec python3 "$(dirname "$0")/launch.py"\n'
    )
    (dst / "start.sh").chmod(0o700)
    if args.smoke:
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(
                [python, "-c", SMOKE],
                cwd=dst,
                check=True,
                env=dict(
                    os.environ,
                    SUD_DB=str(Path(tmp) / "smoke.db"),
                    SUDARSHANA_MODE="test",
                    PYTHONPATH="",
                ),
            )
    print("Installed to", dst)


if __name__ == "__main__":
    main()
