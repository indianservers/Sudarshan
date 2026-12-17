"""Optional operator-installed encoder. No model discovery or downloads."""

import hashlib, os, threading
from pathlib import Path
from fastapi import HTTPException

_gate = threading.Lock()
_encoder = None
_root = os.getenv("SUD_SENTENCE_MODEL")
_version = os.getenv("SUD_SENTENCE_VERSION")
MODEL = (
    "lexical-hash-v1"
    if not _root
    else "sentence-"
    + hashlib.sha256((_root + "|" + (_version or "")).encode()).hexdigest()[:16]
)


def encode(texts):
    global _encoder
    if not _gate.acquire(timeout=4):
        raise HTTPException(429, "Local encoder busy")
    try:
        if _encoder is None:
            path = Path(_root)
            if not _version or not path.is_absolute() or not path.is_dir():
                raise ValueError()
            if not (path / "model.safetensors").is_file():
                raise ValueError()
            from sentence_transformers import SentenceTransformer

            _encoder = SentenceTransformer(
                str(path),
                device="cpu",
                local_files_only=True,
                trust_remote_code=False,
                model_kwargs={"use_safetensors": True},
            )
        data = _encoder.encode(
            texts, batch_size=8, normalize_embeddings=True, show_progress_bar=False
        )
        if data.shape[0] != len(texts) or data.shape[1] > 2048:
            raise ValueError()
        return [{str(i): float(value) for i, value in enumerate(row)} for row in data]
    except Exception:
        raise HTTPException(
            503, "Local encoder unavailable. Check the installed model and revision."
        ) from None
    finally:
        _gate.release()
