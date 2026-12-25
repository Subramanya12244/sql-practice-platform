"""Safe SQL query execution against the practice (Northwind) database."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from typing import Any, List, Optional

import asyncpg
from asyncpg.exceptions import (
    InsufficientPrivilegeError,
    PostgresSyntaxError,
    QueryCanceledError,
    UndefinedTableError,
)

from app.config import get_settings
from app.utils.sql_validator import sanitize_error_message, validate_sql

logger = logging.getLogger(__name__)


@dataclass
class QueryResult:
    success: bool
    execution_time_ms: Optional[float] = None
    row_count: Optional[int] = None
    columns: List[str] = field(default_factory=list)
    rows: List[List[Any]] = field(default_factory=list)
    error_type: Optional[str] = None
    message: Optional[str] = None
    truncated: bool = False


def _serialize_value(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    if isinstance(value, (list, tuple)):
        return [_serialize_value(v) for v in value]
    return value


def _approx_size(value: Any) -> int:
    """Rough in-memory/JSON size of one value, for the result byte budget."""
    if value is None:
        return 4
    if isinstance(value, (str, bytes)):
        return len(value)
    if isinstance(value, (list, tuple)):
        return sum(_approx_size(v) for v in value) + 2
    return 16


# Upper bound on rows fetched per round trip from the server-side cursor.
_FETCH_BATCH = 500


def _next_batch_size(rows_left: int, bytes_left: int, avg_row_bytes: float) -> int:
    """Rows to ask for next so one batch cannot blow far past the byte budget.

    The first fetch is a single row (we know nothing about row size yet).
    After that the batch is sized from the average row seen so far, so with
    1 MB rows and 16 MB left we ask for ~16 rows, not 500.
    """
    if avg_row_bytes <= 0:
        return 1
    by_bytes = int(bytes_left // avg_row_bytes)
    return max(1, min(_FETCH_BATCH, rows_left, by_bytes))


async def fetch_bounded(
    conn: Any, sql: str, *, max_rows: int, max_bytes: int, timeout: float
) -> tuple[list, bool]:
    """Fetch at most max_rows (+1 to detect truncation) and ~max_bytes.

    Uses a server-side cursor, so generate_series(1, 1e9) streams only the
    rows we ask for instead of the whole result landing in memory and being
    trimmed afterwards. Batches are sized from the observed row size and the
    budget is checked per row. Must run inside a transaction.
    Returns (records, truncated).

    Limit: a single row is always received whole, so one enormous value is
    bounded only by statement_timeout and PostgreSQL's 1 GB field limit
    (the validator refuses the obvious repeat()/lpad() forms).
    """
    statement = await conn.prepare(sql, timeout=timeout)
    cursor = await statement.cursor(timeout=timeout)
    records: list = []
    used = 0
    while len(records) <= max_rows:
        avg = used / len(records) if records else 0.0
        want = _next_batch_size(max_rows + 1 - len(records), max_bytes - used, avg)
        batch = await cursor.fetch(want, timeout=timeout)
        if not batch:
            return records, False
        for rec in batch:
            used += sum(_approx_size(v) for v in rec.values())
            if used > max_bytes:
                return records, True
            records.append(rec)
        if len(batch) < want:
            break
    if len(records) > max_rows:
        return records[:max_rows], True
    return records, False


def _database_url_to_dsn(url: str) -> str:
    """Convert SQLAlchemy async URL to asyncpg DSN."""
    # postgresql+asyncpg://user:pass@host:port/db -> postgresql://...
    dsn = url.replace("postgresql+asyncpg://", "postgresql://")
    dsn = dsn.replace("postgres+asyncpg://", "postgresql://")
    return dsn


class QueryExecutor:
    def __init__(self, database_url: Optional[str] = None) -> None:
        self.settings = get_settings()
        # Defaults to Northwind; project databases pass their own read-only URL.
        self.database_url = database_url or self.settings.database_url

    async def execute(self, sql: str, *, for_evaluation: bool = False) -> QueryResult:
        """Execute a validated read-only SQL query.

        When for_evaluation is True, max_rows limit is raised so result
        comparison is complete.
        """
        validation = validate_sql(sql)
        if not validation.ok:
            return QueryResult(
                success=False,
                error_type=validation.error_type or "FORBIDDEN",
                message=validation.error or "Query rejected.",
            )

        timeout = self.settings.query_timeout_seconds
        max_rows = (
            self.settings.query_max_rows * 10
            if for_evaluation
            else self.settings.query_max_rows
        )
        dsn = _database_url_to_dsn(self.database_url)

        conn: Optional[asyncpg.Connection] = None
        try:
            conn = await asyncpg.connect(dsn, timeout=10)
            # Enforce statement timeout at the session level
            await conn.execute(f"SET statement_timeout = '{int(timeout * 1000)}'")
            # Read-only transaction as defence in depth
            await conn.execute("SET default_transaction_read_only = on")
            # BEGIN READ ONLY via asyncpg's transaction helper: server-side
            # cursors refuse to open unless asyncpg itself started the
            # transaction (a raw "BEGIN" is not tracked).
            async with conn.transaction(readonly=True):
                start = time.perf_counter()
                # Fetch one extra row to detect truncation, through a server-side
                # cursor with a byte budget (see fetch_bounded).
                records, truncated = await fetch_bounded(
                    conn,
                    sql.strip().rstrip(";"),
                    max_rows=max_rows,
                    max_bytes=self.settings.query_max_result_mb * 1024 * 1024,
                    timeout=timeout,
                )
                elapsed_ms = (time.perf_counter() - start) * 1000

            columns: List[str] = []
            rows: List[List[Any]] = []
            if records:
                columns = list(records[0].keys())
                for rec in records:
                    rows.append([_serialize_value(rec[c]) for c in columns])

            return QueryResult(
                success=True,
                execution_time_ms=round(elapsed_ms, 2),
                row_count=len(rows),
                columns=columns,
                rows=rows,
                truncated=truncated,
                message="Query executed successfully"
                + (" (results truncated)" if truncated else ""),
            )

        except QueryCanceledError:
            return QueryResult(
                success=False,
                error_type="TIMEOUT",
                message="Query execution exceeded the allowed time.",
            )
        except InsufficientPrivilegeError:
            return QueryResult(
                success=False,
                error_type="PERMISSION",
                message="This operation is not permitted.",
            )
        except UndefinedTableError as e:
            return QueryResult(
                success=False,
                error_type="SQL_ERROR",
                message=sanitize_error_message(f'Relation does not exist. {e}'),
            )
        except PostgresSyntaxError as e:
            return QueryResult(
                success=False,
                error_type="SQL_ERROR",
                message=sanitize_error_message(f"SQL Error\n{e}"),
            )
        except asyncpg.PostgresError as e:
            return QueryResult(
                success=False,
                error_type="SQL_ERROR",
                message=sanitize_error_message(str(e)),
            )
        except TimeoutError:
            return QueryResult(
                success=False,
                error_type="TIMEOUT",
                message="Query execution exceeded the allowed time.",
            )
        except OSError as e:
            return QueryResult(
                success=False,
                error_type="CONNECTION",
                message=sanitize_error_message(
                    f"Could not connect to the practice database. {e}"
                ),
            )
        except Exception as e:
            # Unexpected errors can carry driver internals; log them, show a
            # generic message.
            logger.exception("Query execution failed unexpectedly")
            return QueryResult(
                success=False,
                error_type="INTERNAL",
                message=sanitize_error_message(
                    f"The query could not be run ({type(e).__name__})."
                ),
            )
        finally:
            if conn is not None and not conn.is_closed():
                try:
                    await conn.close()
                except Exception:
                    pass
