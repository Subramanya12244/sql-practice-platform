"""Request guards for a local, single-user API.

The backend has no login: it trusts whoever can reach it. That is fine for
the person at the keyboard, but any web page they open can also send requests
to http://localhost:8000. These guards make sure only the DataForge frontend
(and the API's own /docs page) can change anything:

* Host allow-list (Starlette's TrustedHostMiddleware, added in main.py) stops
  DNS rebinding, where a public hostname is re-pointed at 127.0.0.1 so the
  browser treats the API as same-origin with an attacker's page.
* WriteGuardMiddleware rejects POST/PUT/PATCH/DELETE whose Origin is not on the
  allow-list, refuses request bodies that are not JSON or multipart (the
  content types a plain HTML form can send without CORS are blocked unless the
  origin is trusted), and caps the request body size before it is read.

Requests without an Origin header (curl, scripts, the smoke tests) are let
through: browsers always send Origin on cross-origin writes, so a missing
Origin means the request did not come from another site's page.
"""

from __future__ import annotations

import json
from typing import Iterable, Optional

from fastapi import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

UNSAFE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})
ALLOWED_BODY_TYPES = frozenset({"application/json", "multipart/form-data"})


class BodyTooLarge(HTTPException):
    """Raised from the wrapped `receive` when a streamed body passes its cap.

    It subclasses HTTPException so FastAPI's body parser re-raises it as a 413
    instead of folding it into a generic 400 "error parsing the body".
    """

    def __init__(self, limit: int) -> None:
        super().__init__(
            status_code=413,
            detail=f"Request body exceeds {limit // (1024 * 1024)} MB.",
        )


def _header(scope: Scope, name: bytes) -> Optional[str]:
    for key, value in scope.get("headers") or []:
        if key == name:
            return value.decode("latin-1")
    return None


def _normalise_origin(origin: str) -> str:
    return origin.strip().rstrip("/").lower()


async def _send_json(send: Send, status: int, detail: str) -> None:
    body = json.dumps({"detail": detail}).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": status,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("ascii")),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})


class WriteGuardMiddleware:
    """Origin + content-type + body-size checks for state-changing requests."""

    def __init__(
        self,
        app: ASGIApp,
        *,
        trusted_origins: Iterable[str],
        max_multipart_bytes: int,
        max_other_bytes: int,
    ) -> None:
        self.app = app
        self.trusted_origins = {_normalise_origin(o) for o in trusted_origins}
        self.max_multipart_bytes = max_multipart_bytes
        self.max_other_bytes = max_other_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope.get("method") not in UNSAFE_METHODS:
            await self.app(scope, receive, send)
            return

        origin = _header(scope, b"origin")
        if origin is not None:
            # "null" is what sandboxed iframes and file:// pages send; never trust it.
            if _normalise_origin(origin) not in self.trusted_origins:
                await _send_json(send, 403, "Cross-origin request blocked.")
                return
        elif (_header(scope, b"sec-fetch-site") or "").lower() == "cross-site":
            # Belt and braces for browsers that omit Origin but send fetch metadata.
            await _send_json(send, 403, "Cross-origin request blocked.")
            return

        content_type = (_header(scope, b"content-type") or "").split(";")[0].strip().lower()
        length_header = _header(scope, b"content-length")
        chunked = "chunked" in (_header(scope, b"transfer-encoding") or "").lower()
        try:
            declared = int(length_header) if length_header is not None else None
        except ValueError:
            await _send_json(send, 400, "Invalid Content-Length header.")
            return
        has_body = chunked or (declared is not None and declared > 0)

        if has_body and content_type not in ALLOWED_BODY_TYPES:
            await _send_json(
                send, 415, "Send application/json or multipart/form-data."
            )
            return

        limit = (
            self.max_multipart_bytes
            if content_type == "multipart/form-data"
            else self.max_other_bytes
        )
        if declared is not None and declared > limit:
            await _send_json(send, 413, BodyTooLarge(limit).detail)
            return

        received = 0

        async def capped_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise BodyTooLarge(limit)
            return message

        started = False

        async def tracking_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, capped_receive, tracking_send)
        except BodyTooLarge as exc:
            # Only reached if something below did not turn it into a response.
            if not started:
                await _send_json(send, 413, str(exc.detail))
