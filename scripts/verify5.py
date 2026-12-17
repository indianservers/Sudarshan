"""Offline smoke check for a trusted preview built on this machine."""

import hashlib, sys, zipfile, tempfile, subprocess
from pathlib import Path


def verify(archive):
    expected = archive.with_suffix(".zip.sha256").read_text(encoding="ascii").split()[0]
    if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
        raise ValueError("Archive digest mismatch")
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(archive) as z:
        dest = Path(tmp) / "package"
        names = z.namelist()
        manifest = {
            line[66:]: line[:64] for line in z.read("SHA256SUMS").decode().splitlines()
        }
        if len(set(names)) != len(names) or set(names) != set(manifest) | {
            "SHA256SUMS"
        }:
            raise ValueError("Manifest mismatch")
        for n, h in manifest.items():
            if (
                not (dest / n).resolve().is_relative_to(dest.resolve())
                or n.endswith((".db", ".key", ".pem", ".log", ".env"))
                or hashlib.sha256(z.read(n)).hexdigest() != h
            ):
                raise ValueError(n)
        z.extractall(dest)
        print("Verified", len(manifest), "entries")
        subprocess.run(
            [
                sys.executable,
                "scripts/install5.py",
                "--destination",
                str(Path(tmp) / "installed"),
                "--smoke",
                "--use-current-python",
            ],
            cwd=dest,
            check=True,
        )


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
