"""Inventory review markers without copying source snippets into the audit."""

import ast
import re
import subprocess
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1]
pattern = re.compile(
    r"\b(?:TODO|FIXME|mock(?:s|ed|ing|transport)?|fake|dummy|placeholder(?:data)?|simulat(?:e|ed|ion)|hard[ -]?coded|not implemented|static sample responses?)\b",
    re.I,
)
paths = (
    subprocess.check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
        cwd=root,
    )
    .decode()
    .split("\0")
)
files = markers = 0
counts = Counter()
out = [
    "# Source marker inventory",
    "",
    "Generated with python scripts/audit_phase6.py. Each row groups matching lines by file, marker and disposition. Inclusion identifies a review location. It does not prove the absence of defects elsewhere.",
    "",
    "| File | Marker | Lines | Disposition |",
    "|---|---|---|---|",
]
skip = {
    "scripts/audit_phase6.py",
    "docs/phase6_markers.md",
    "PHASE_6_AUDIT.md",
    "frontend/package-lock.json",
    "docs/inventory/sbom.cdx.json",
    "docs/inventory/THIRD_PARTY_NOTICES.txt",
}
for name in sorted(paths):
    path = root / name
    if not name or name in skip or not path.is_file() or path.suffix == ".png":
        continue
    text = path.read_text(encoding="utf-8-sig")
    files += 1
    if path.suffix == ".py":
        ast.parse(text, filename=name)
    hits = {}
    for number, line in enumerate(text.splitlines(), 1):
        for match in pattern.finditer(line):
            term = match.group().lower()
            if (
                path.name.startswith("test_")
                or ".test." in name
                or name.endswith(".cjs")
                or name.startswith("test-lab/")
            ):
                role = "Test fixture or regression"
            elif name.endswith(".md"):
                role = "Documentation"
            elif term == "placeholder" and path.suffix in (".tsx", ".css", ".ts"):
                role = "UI input hint"
            elif term == "placeholderdata":
                role = "Query cache during refresh"
            elif name in {
                "backend/assessment.py",
                "frontend/src/requests.tsx",
            } and term.startswith("simulat"):
                role = "Lab provenance or exercise"
            else:
                role = "Manual review"
            counts[role] += 1
            markers += 1
            hits.setdefault((term, role), []).append(str(number))
    for (term, role), lines in hits.items():
        out.append(f"| {name} | {term} | {', '.join(lines)} | {role} |")
out.extend(
    [
        "",
        f"Inspected {files} files with {markers} matches. Excludes PNGs, generated dependency notices, SBOM, lockfile and this audit's own script and output.",
    ]
)
(root / "docs/phase6_markers.md").write_text("\n".join(out) + "\n", encoding="utf8")
print(files, markers, counts)
