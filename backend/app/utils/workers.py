"""Run CPU-heavy parsing off the event loop with a time budget.

Parsing a spreadsheet or a big JSON export is synchronous pandas / openpyxl
work. Done inside an `async def` route it blocks the event loop, so every other
request (even /health) waits. `run_in_worker` moves it to a thread and stops
waiting after `timeout` seconds.

A Python thread cannot be killed, so a timed-out job keeps running in the
background until it finishes. That is why the parsers also enforce hard caps
(bytes, unpacked size, rows, columns): the caps bound the total work and the
timeout bounds how long the client waits.

Abandoned threads still count: a live-thread counter is incremented when a
job starts and decremented only when its thread really exits. Once
MAX_LIVE_WORKERS threads are alive (running or abandoned), new jobs are
refused with WorkerBusy instead of stacking more threads behind slow ones.
"""

from __future__ import annotations

import asyncio
import threading
from typing import Any, Callable, TypeVar

import anyio

T = TypeVar("T")

MAX_LIVE_WORKERS = 2

_live_lock = threading.Lock()
_live_workers = 0


class WorkerTimeout(TimeoutError):
    """The worker did not finish within its time budget."""


class WorkerBusy(RuntimeError):
    """Too many parse threads are still alive; try again shortly (HTTP 503)."""


def live_workers() -> int:
    with _live_lock:
        return _live_workers


def _release() -> None:
    global _live_workers
    with _live_lock:
        _live_workers -= 1


async def run_in_worker(
    func: Callable[..., T], *args: Any, timeout: float, **kwargs: Any
) -> T:
    global _live_workers
    with _live_lock:
        if _live_workers >= MAX_LIVE_WORKERS:
            raise WorkerBusy(
                "The server is still processing earlier uploads. Try again in a minute."
            )
        _live_workers += 1

    # "started" / "skip" settle the race between a thread starting and the
    # caller giving up before it started, so the slot is released exactly once.
    state = {"started": False, "skip": False}

    def call() -> T:
        with _live_lock:
            if state["skip"]:
                raise WorkerTimeout("Abandoned before it started.")
            state["started"] = True
        try:
            return func(*args, **kwargs)
        finally:
            # Runs when the thread really finishes, even after the caller
            # stopped waiting, so abandoned threads keep their slot.
            _release()

    try:
        return await asyncio.wait_for(
            # abandon_on_cancel: without it anyio waits for the thread to
            # finish before honouring the timeout, which defeats the budget.
            anyio.to_thread.run_sync(call, abandon_on_cancel=True),
            timeout=timeout,
        )
    except asyncio.TimeoutError as exc:
        raise WorkerTimeout(
            f"Processing took longer than {timeout:g} s and was abandoned."
        ) from exc
    finally:
        with _live_lock:
            if not state["started"] and not state["skip"]:
                state["skip"] = True
                _live_workers -= 1
