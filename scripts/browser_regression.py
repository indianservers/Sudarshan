"""Run a copy of local browser tests while the previous live demo stays open."""

import tempfile, os, shutil, sys, subprocess
from pathlib import Path

root = Path.cwd()
shift = 20000 if sys.argv[1:] == ["phase5"] else 10000
with tempfile.TemporaryDirectory() as td:
    base = Path(td)
    for name in ("backend", "sdk", "test-lab", "frontend/dist", "scripts"):
        shutil.copytree(
            root / name, base / name, ignore=shutil.ignore_patterns("__pycache__")
        )
    for f in (root / "frontend").glob("*.cjs"):
        shutil.copy(f, base / "frontend")
    for f in [
        *base.rglob("*.py"),
        *base.rglob("*.cjs"),
        *(base / "frontend/dist/assets").glob("*.js"),
    ]:
        s = f.read_text(encoding="utf8")
        for port in (8765, 8878, 8879):
            s = s.replace("127.0.0.1:" + str(port), "127.0.0.1:" + str(port + shift))
        if f.suffix in [".py", ".cjs", ".js"]:
            import re

            s = re.sub(
                r"\b(8765|8878|8879)\b", lambda m: str(int(m[0]) + shift), s
            ).replace(".venv/Scripts/python.exe", sys.executable.replace(chr(92), "/"))
        f.write_text(s, encoding="utf8")
    (base / "docs/phase2").mkdir(parents=True)
    (base / "docs/phase3").mkdir()
    (base / "docs/phase4").mkdir()
    (base / "docs/phase5").mkdir()
    os.environ["NODE_PATH"] = str(root / "frontend/node_modules")
    for suite in sys.argv[1:]:
        subprocess.run(
            [sys.executable, "scripts/check.py", "frontend/" + suite + ".cjs"],
            cwd=base,
            check=True,
        )
    if "phase5" in sys.argv:
        shutil.copytree(base / "docs/phase5", root / "docs/phase5", dirs_exist_ok=True)
    if "--images" in os.environ.get("SUD_OPTIONS", "") and "phase4" in sys.argv:
        shutil.copytree(base / "docs/phase4", root / "docs/phase4", dirs_exist_ok=True)
    if "--images" in os.environ.get("SUD_OPTIONS", "") and "phase3" in sys.argv:
        shutil.copytree(base / "docs/phase3", root / "docs/phase3", dirs_exist_ok=True)
