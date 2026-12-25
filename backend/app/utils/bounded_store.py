"""A small in-memory key/value store with an entry cap and an expiry time.

Several routes keep upload previews in process memory between a "preview" and
a "confirm" call. A plain dict never forgets anything, so repeated uploads
(ChatGPT exports can be hundreds of MB) grow the process until it dies. This
store drops the least recently used entry once it is full and forgets entries
older than `ttl_seconds`.
"""

from __future__ import annotations

import threading
import time
from collections import OrderedDict
from typing import Any, Generic, Hashable, Optional, Tuple, TypeVar

K = TypeVar("K", bound=Hashable)
V = TypeVar("V")

_MISSING = object()


class BoundedStore(Generic[K, V]):
    def __init__(self, *, max_entries: int, ttl_seconds: float) -> None:
        if max_entries < 1:
            raise ValueError("max_entries must be at least 1")
        self.max_entries = max_entries
        self.ttl_seconds = ttl_seconds
        self._data: "OrderedDict[K, Tuple[float, V]]" = OrderedDict()
        # Route handlers run on the event loop, but parsing helpers may touch
        # the store from worker threads, so guard every access.
        self._lock = threading.Lock()

    def _expired(self, stamp: float, now: float) -> bool:
        return now - stamp > self.ttl_seconds

    def _purge(self, now: float) -> None:
        stale = [k for k, (stamp, _) in self._data.items() if self._expired(stamp, now)]
        for key in stale:
            del self._data[key]

    def __setitem__(self, key: K, value: V) -> None:
        now = time.monotonic()
        with self._lock:
            self._purge(now)
            self._data[key] = (now, value)
            self._data.move_to_end(key)
            while len(self._data) > self.max_entries:
                self._data.popitem(last=False)

    def get(self, key: K, default: Optional[V] = None) -> Optional[V]:
        now = time.monotonic()
        with self._lock:
            item = self._data.get(key)
            if item is None:
                return default
            stamp, value = item
            if self._expired(stamp, now):
                del self._data[key]
                return default
            self._data.move_to_end(key)
            return value

    def pop(self, key: K, default: Any = _MISSING) -> Any:
        with self._lock:
            item = self._data.pop(key, None)
        if item is None:
            if default is _MISSING:
                raise KeyError(key)
            return default
        return item[1]

    def __contains__(self, key: object) -> bool:
        return self.get(key) is not None  # type: ignore[arg-type]

    def __len__(self) -> int:
        with self._lock:
            self._purge(time.monotonic())
            return len(self._data)

    def clear(self) -> None:
        with self._lock:
            self._data.clear()
