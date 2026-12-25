"""Streamed, size-capped reads of uploaded files.

`await upload.read()` pulls the whole file into memory before any size check,
so a 2 GB upload is fully buffered just to be told it is too big. These
helpers copy in 1 MB chunks and stop as soon as the running total passes the
cap. (WriteGuardMiddleware also refuses bodies whose Content-Length is over
the global ceiling before the multipart parser starts.)
"""

from __future__ import annotations

from pathlib import Path

from fastapi import HTTPException, UploadFile

CHUNK_BYTES = 1024 * 1024


def _too_large(limit_bytes: int, label: str) -> HTTPException:
    return HTTPException(
        status_code=413,
        detail=f"{label} exceeds {limit_bytes // (1024 * 1024)} MB.",
    )


async def save_upload_capped(
    upload: UploadFile,
    dest: Path,
    *,
    limit_bytes: int,
    already_used: int = 0,
    label: str = "Upload",
) -> int:
    """Copy `upload` to `dest`; return the new running total of bytes.

    `already_used` lets several files in one request share a single cap.
    The partial file is removed if the cap is hit.
    """
    total = already_used
    try:
        with dest.open("wb") as out:
            while True:
                chunk = await upload.read(CHUNK_BYTES)
                if not chunk:
                    break
                total += len(chunk)
                if total > limit_bytes:
                    raise _too_large(limit_bytes, label)
                out.write(chunk)
    except HTTPException:
        dest.unlink(missing_ok=True)
        raise
    return total


async def read_upload_capped(
    upload: UploadFile, *, limit_bytes: int, label: str = "File"
) -> bytes:
    """Read `upload` into memory, refusing anything over `limit_bytes`."""
    parts: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > limit_bytes:
            raise _too_large(limit_bytes, label)
        parts.append(chunk)
    return b"".join(parts)
