"""Run CPU-heavy parsing off the event loop with a time budget.

Parsing a spreadsheet or a big JSON export is synchronous pandas / openpyxl
work. Done inside an `async def` route it blocks the event loop, so every other
request (even /health) waits. `run_in_worker` moves it to a thread and stops
waiting after `timeout` seconds.

A Python thread cannot be killed, so a timed-out job keeps running in the
background until it finishes. That is why the parsers also enforce hard caps
(bytes, unpacked size, rows, columns): the caps bound the total work and the
timeout bounds how long the client waits. The limiter keeps at most two parse
jobs alive at once so a burst of uploads cannot occupy the whole thread pool.
"""

from __future__ import annotations

import asyncio
import functools
from typing import Any, Callable, TypeVar

import anyio

T = TypeVar("T")

_PARSE_LIMITER = anyio.CapacityLimiter(2)


class WorkerTimeout(TimeoutError):
    """The worker did not finish within its time budget."""


async def run_in_worker(
    func: Callable[..., T], *args: Any, timeout: float, **kwargs: Any
) -> T:
    call = functools.partial(func, *args, **kwargs)
    try:
        return await asyncio.wait_for(
            # abandon_on_cancel: without it anyio waits for the thread to
            # finish before honouring the timeout, which defeats the budget.
            anyio.to_thread.run_sync(
                call, limiter=_PARSE_LIMITER, abandon_on_cancel=True
            ),
            timeout=timeout,
        )
    except asyncio.TimeoutError as exc:
        raise WorkerTimeout(
            f"Processing took longer than {timeout:g} s and was abandoned."
        ) from exc
