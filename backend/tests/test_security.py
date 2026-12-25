"""Regression tests for the local backend security findings (V-LOCAL-2..8).

V-LOCAL-1 needs a real PostgreSQL server and lives in test_project_roles_pg.py.
None of these tests touch a database: requests are rejected (or validated)
before any connection is opened.
"""

from __future__ import annotations

import asyncio
import io
import re
import time
import zipfile
from pathlib import Path
from types import SimpleNamespace

import httpx
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app
from app.services.dataset_inference import (
    DatasetLimitError,
    DatasetLimits,
    inspect_xlsx,
    read_file,
)
from app.services.query_executor import fetch_bounded
from app.utils.bounded_store import BoundedStore
from app.utils.safe_paths import (
    UnsafePathError,
    github_contents_url,
    resolve_inside,
    safe_repo_relpath,
)
from app.utils.sql_validator import sanitize_error_message, validate_sql
from app.utils.workers import WorkerTimeout, run_in_worker

REPO_ROOT = Path(__file__).resolve().parents[2]
EVIL = "http://evil.example"


@pytest.fixture
def client() -> TestClient:
    # TestClient's default Host is "testserver", which the Host allow-list
    # rejects; use the real local host name.
    return TestClient(app, base_url="http://localhost")


# ---------------------------------------------------------------------------
# V-LOCAL-2: Origin / Host / content-type guard
# ---------------------------------------------------------------------------


def test_cross_origin_write_rejected(client: TestClient):
    # Brief: POST /api/questions, evil Origin, no Content-Type -> 403/415.
    r = client.post("/api/questions", content=b'{"title":"x"}', headers={"Origin": EVIL})
    assert r.status_code in (403, 415)
    # Brief: GET /health with a rebinding Host -> 400.
    r = client.get("/health", headers={"Host": "evil.example:8000"})
    assert r.status_code == 400


@pytest.mark.parametrize(
    "headers,expected",
    [
        ({"Origin": EVIL, "Content-Type": "application/json"}, 403),
        ({"Origin": "null", "Content-Type": "application/json"}, 403),
        # A plain HTML form post needs no CORS preflight; refuse its body type.
        ({"Content-Type": "text/plain"}, 415),
        ({"Content-Type": "application/x-www-form-urlencoded"}, 415),
        ({"Sec-Fetch-Site": "cross-site", "Content-Type": "application/json"}, 403),
    ],
)
def test_write_guard_variants(client: TestClient, headers, expected):
    r = client.post("/api/questions", content=b"{}", headers=headers)
    assert r.status_code == expected


@pytest.mark.parametrize(
    "origin", ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8000"]
)
def test_trusted_origin_reaches_route(client: TestClient, origin: str):
    # Reaches the route and fails body validation (422), i.e. the guard let
    # it through. No DB work happens for an invalid body.
    r = client.post(
        "/api/questions",
        json={"title": "x"},
        headers={"Origin": origin},
    )
    assert r.status_code == 422


def test_get_and_health_unaffected(client: TestClient):
    assert client.get("/health").status_code == 200
    assert client.get("/health", headers={"Host": "127.0.0.1:8000"}).status_code == 200
    # Reads from another origin are still governed by CORS only (no 403).
    assert client.get("/health", headers={"Origin": EVIL}).status_code == 200


def test_oversized_body_rejected_before_parsing(client: TestClient):
    limit = get_settings().max_json_body_mb * 1024 * 1024
    r = client.post(
        "/api/questions",
        content=b"x",
        headers={"Content-Type": "application/json", "Content-Length": str(limit + 1)},
    )
    assert r.status_code == 413


# ---------------------------------------------------------------------------
# V-LOCAL-3: docs paths stay inside the repo, no surprise pushes
# ---------------------------------------------------------------------------


class _FakeResult:
    def __init__(self, value=None, items=None):
        self._value = value
        self._items = items or []

    def scalar_one_or_none(self):
        return self._value

    def scalars(self):
        return SimpleNamespace(all=lambda: list(self._items))


class _FakeDb:
    """Returns one question for the first lookup, empty lists afterwards."""

    def __init__(self, question):
        self.question = question

    async def execute(self, *_args, **_kwargs):
        return _FakeResult(value=self.question, items=[])

    async def flush(self):
        return None


def _question(folder: str, md_path=None, sql_path=None):
    return SimpleNamespace(
        id=1,
        question_number=7,
        title="Top customers",
        difficulty="Easy",
        topic="SELECT",
        subtopic=None,
        business_problem="Find them.",
        objective="",
        description="",
        tables_used=[],
        expected_columns=[],
        expected_output="",
        concepts_used=[],
        why_this_approach="",
        common_mistakes=[],
        interview_followups=[],
        learning_outcomes=[],
        reference_query="SELECT 1",
        related_question_numbers=[],
        folder_category=folder,
        github_md_path=md_path,
        github_sql_path=sql_path,
        has_md=False,
        has_sql=False,
        github_status="app_only",
    )


@pytest.mark.parametrize(
    "folder,md_path",
    [
        ("../escape", None),
        ("05_CTE", "../../../../repos/example/OTHER/contents/x.md"),
        ("05_CTE", "/etc/x.md"),
    ],
)
async def test_docs_path_stays_in_repo(tmp_path: Path, monkeypatch, folder, md_path):
    from app.services import github_service as gs

    repo = tmp_path / "repo"
    repo.mkdir()
    settings = get_settings()
    monkeypatch.setattr(settings, "northwind_repo_path", str(repo))
    monkeypatch.setattr(settings, "github_token", "test-token")
    monkeypatch.setattr(settings, "github_repository", "owner/docs")

    calls: list[httpx.Request] = []
    transport = httpx.MockTransport(lambda req: calls.append(req) or httpx.Response(200, json={}))
    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        gs.httpx, "AsyncClient", lambda *a, **k: real_client(transport=transport)
    )

    service = gs.GitHubQuestionService(_FakeDb(_question(folder, md_path)))
    with pytest.raises(UnsafePathError):
        await service.write_docs_local(7, also_push=True)

    assert calls == []  # nothing sent to GitHub
    assert list(tmp_path.rglob("*.md")) == []  # nothing written anywhere
    assert not (tmp_path / "escape").exists()


async def test_docs_write_returns_relative_paths(tmp_path: Path, monkeypatch):
    from app.services import github_service as gs

    repo = tmp_path / "repo"
    repo.mkdir()
    monkeypatch.setattr(get_settings(), "northwind_repo_path", str(repo))
    service = gs.GitHubQuestionService(_FakeDb(_question("05_CTE")))
    result = await service.write_docs_local(7, also_push=False)
    assert result["md_path"] == "05_CTE/Q7_Top_customers.md"
    assert not result["md_path"].startswith("/")
    assert (repo / "05_CTE" / "Q7_Top_customers.md").exists()


def test_create_question_rejects_traversal_folder(client: TestClient):
    r = client.post(
        "/api/questions",
        json={
            "title": "Escape",
            "topic": "SELECT",
            "difficulty": "Easy",
            "business_problem": "Write outside the repo.",
            "folder_category": "../escape",
        },
    )
    assert r.status_code in (400, 422)


def test_push_to_github_defaults_false():
    from app.schemas import GitHubDocsConfirmRequest

    assert GitHubDocsConfirmRequest(question_number=1).push_to_github is False


def test_github_url_helpers(tmp_path: Path):
    assert (
        github_contents_url("owner/docs", "05_CTE/Q1 (x).md")
        == "https://api.github.com/repos/owner/docs/contents/05_CTE/Q1%20%28x%29.md"
    )
    for bad in ["../x.md", "a/../../b.md", "/abs.md", "a\\b.md", "a/.hidden.md", "a?b/c.md"]:
        with pytest.raises(UnsafePathError):
            safe_repo_relpath(bad)
    with pytest.raises(UnsafePathError):
        github_contents_url("owner/../x", "a/b.md")
    # A symlinked folder pointing outside the repo is caught after resolve().
    outside = tmp_path / "outside"
    outside.mkdir()
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / "linked").symlink_to(outside, target_is_directory=True)
    with pytest.raises(UnsafePathError):
        resolve_inside(repo, "linked/x.md")


# ---------------------------------------------------------------------------
# V-LOCAL-4 / V-LOCAL-8: compose, init scripts, Dockerfile, Vite
# ---------------------------------------------------------------------------


def _compose_ports(text: str) -> list[str]:
    ports: list[str] = []
    in_ports = False
    indent = 0
    for line in text.splitlines():
        stripped = line.strip()
        if stripped == "ports:":
            in_ports, indent = True, len(line) - len(line.lstrip())
            continue
        if in_ports:
            if stripped.startswith("- ") and len(line) - len(line.lstrip()) > indent:
                ports.append(stripped[2:].strip().strip("\"'"))
                continue
            if stripped and not stripped.startswith("#"):
                in_ports = False
    return ports


def test_compose_ports_loopback_only():
    text = (REPO_ROOT / "docker-compose.yml").read_text()
    ports = _compose_ports(text)
    assert ports, "expected published ports in docker-compose.yml"
    for port in ports:
        assert port.startswith("127.0.0.1:"), port
    # Passwords must come from .env, never a literal.
    values = re.findall(r"^\s*POSTGRES_PASSWORD:\s*(.+)$", text, re.MULTILINE)
    assert values and all(v.strip().startswith("${") for v in values)
    for literal in ("postgres:postgres@", ":readonly_pass@", ":app_pass@"):
        assert literal not in text
    code_lines = [ln for ln in text.splitlines() if not ln.strip().startswith("#")]
    assert not any("--reload" in ln for ln in code_lines)


def test_init_scripts_have_no_fixed_passwords():
    for name in ("init.sh", "roles.sh"):
        text = (REPO_ROOT / "database" / name).read_text()
        # No hard-coded PASSWORD '...' literal; passwords arrive as psql vars.
        assert not re.search(r"PASSWORD\s+'", text), name
        assert "'readonly_pass'" not in text and "'app_pass'" not in text, name


def test_backend_image_runs_as_non_root():
    text = (REPO_ROOT / "backend" / "Dockerfile").read_text()
    users = re.findall(r"^USER\s+(\S+)", text, re.MULTILINE)
    assert users and users[-1] not in ("root", "0")


def test_vite_dev_server_not_on_all_interfaces():
    text = (REPO_ROOT / "frontend" / "vite.config.ts").read_text()
    assert "host: true" not in text
    assert '"localhost"' in text


# ---------------------------------------------------------------------------
# V-LOCAL-5: upload size, zip bombs, event loop stays free, bounded stores
# ---------------------------------------------------------------------------


def _xlsx_bomb(rows: int) -> bytes:
    """A tiny .xlsx whose single sheet unpacks to tens of MB of rows."""
    sheet = (
        b'<?xml version="1.0" encoding="UTF-8"?>'
        b'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        b"<sheetData>" + b"<row><c><v>1</v></c></row>" * rows + b"</sheetData></worksheet>"
    )
    parts = {
        "[Content_Types].xml": (
            b'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            b'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            b'<Default Extension="xml" ContentType="application/xml"/>'
            b'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            b'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            b"</Types>"
        ),
        "_rels/.rels": (
            b'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            b'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            b"</Relationships>"
        ),
        "xl/workbook.xml": (
            b'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            b'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            b'<sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'
        ),
        "xl/_rels/workbook.xml.rels": (
            b'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            b'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            b"</Relationships>"
        ),
        "xl/worksheets/sheet1.xml": sheet,
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in parts.items():
            archive.writestr(name, data)
    return buf.getvalue()


async def test_xlsx_bomb_rejected():
    bomb = _xlsx_bomb(3_000_000)  # ~80 MB unpacked
    assert len(bomb) < 1024 * 1024  # well under a megabyte on the wire

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://localhost") as http:

        async def upload():
            started = time.perf_counter()
            r = await http.post(
                "/api/projects",
                data={"name": "bomb"},
                files={"files": ("bomb.xlsx", bomb, "application/octet-stream")},
            )
            return r, time.perf_counter() - started

        async def health():
            await asyncio.sleep(0.01)
            started = time.perf_counter()
            r = await http.get("/health")
            return r, time.perf_counter() - started

        (up, up_secs), (hc, hc_secs) = await asyncio.gather(upload(), health())

    assert up.status_code == 413, up.text
    assert up_secs < 2.0
    assert hc.status_code == 200 and hc_secs < 2.0


def test_inspect_xlsx_ratio_and_size(tmp_path: Path):
    limits = DatasetLimits(xlsx_max_unpacked_bytes=1024 * 1024 * 1024, xlsx_ratio_floor_bytes=1024)
    path = tmp_path / "ratio.xlsx"
    path.write_bytes(_xlsx_bomb(200_000))
    with pytest.raises(DatasetLimitError, match="zip bomb"):
        inspect_xlsx(path, limits)
    with pytest.raises(DatasetLimitError, match="unpacks to"):
        inspect_xlsx(path, DatasetLimits(xlsx_max_unpacked_bytes=1024))


def test_row_and_column_caps(tmp_path: Path):
    csv = tmp_path / "many.csv"
    pd.DataFrame({"a": range(20), "b": range(20)}).to_csv(csv, index=False)
    with pytest.raises(DatasetLimitError, match="rows"):
        read_file(csv, DatasetLimits(max_rows=10))
    with pytest.raises(DatasetLimitError, match="columns"):
        read_file(csv, DatasetLimits(max_columns=1))
    # Within limits it still reads everything.
    [(name, frame)] = read_file(csv, DatasetLimits(max_rows=20))
    assert name == "many" and len(frame) == 20


async def test_worker_timeout_does_not_block():
    started = time.perf_counter()
    with pytest.raises(WorkerTimeout):
        await run_in_worker(time.sleep, 1.5, timeout=0.2)
    assert time.perf_counter() - started < 1.0


def test_bounded_store_evicts_and_expires(monkeypatch):
    store: BoundedStore[str, int] = BoundedStore(max_entries=2, ttl_seconds=10)
    store["a"] = 1
    store["b"] = 2
    assert store.get("a") == 1  # touch "a" so "b" is least recently used
    store["c"] = 3
    assert store.get("b") is None and store.get("a") == 1 and len(store) == 2

    clock = [1000.0]
    monkeypatch.setattr("app.utils.bounded_store.time.monotonic", lambda: clock[0])
    fresh: BoundedStore[str, int] = BoundedStore(max_entries=5, ttl_seconds=10)
    fresh["x"] = 1
    clock[0] += 11
    assert fresh.get("x") is None
    assert fresh.pop("missing", None) is None


def test_upload_streams_with_running_cap(client: TestClient, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_markdown_upload_mb", 1)
    big = b"# Title\n" + b"x" * (1024 * 1024 + 10)
    r = client.post(
        "/api/questions/parse-markdown/upload",
        files={"file": ("q.md", big, "text/markdown")},
    )
    assert r.status_code == 413


# ---------------------------------------------------------------------------
# V-LOCAL-6: validator deny-list and bounded result fetching
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT pg_sleep(60)",
        "SELECT pg_catalog.pg_sleep(1)",
        'SELECT "pg_sleep"(1)',
        "SELECT set_config('statement_timeout', '0', false)",
        "SELECT pg_read_file('/etc/passwd')",
        "SELECT pg_read_binary_file('/etc/passwd')",
        "SELECT lo_import('/etc/passwd')",
        "SELECT * FROM dblink('host=x', 'select 1') AS t(a int)",
        "SELECT pg_terminate_backend(1)",
        "SELECT pg_advisory_lock(1)",
        "SELECT repeat('x', 1000000000)",
        "SELECT lpad('x', 1000000000)",
        "SELECT * INTO stolen FROM customers",
        "SELECT ( ; COMMIT",
        "SELECT query_to_xml('select pg_sleep(9)', true, true, '')",
        "SELECT nextval('orders_id_seq')",
        "SELECT * FROM customers FOR UPDATE",
        "WITH x AS (SELECT pg_sleep(1)) SELECT * FROM x",
        "SELECT 1 FROM (SELECT pg_ls_dir('.')) d",
    ],
)
def test_validator_rejects_side_effects(sql: str):
    assert validate_sql(sql).ok is False


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT category_id, repeat('*', COUNT(*)::int) FROM products GROUP BY 1",
        "SELECT DISTINCT ON (customer_id) customer_id, order_date FROM orders "
        "ORDER BY customer_id, order_date DESC",
        "SELECT COUNT(*) FILTER (WHERE freight > 10) FROM orders",
        "SELECT * FROM generate_series(1, 10) g",
        "SELECT string_agg(company_name, ', ' ORDER BY company_name) FROM customers",
        "SELECT lpad(customer_id, 10, '0'), now() - interval '1 day' FROM customers",
        "SELECT lo_price FROM t",  # column names are not function calls
    ],
)
def test_validator_keeps_practice_queries(sql: str):
    assert validate_sql(sql).ok is True


def test_reference_solutions_still_pass():
    """No shipped reference solution may be caught by the new deny-list.

    A handful of reference queries already fail the existing single-statement
    rule (a trailing comment block after ';'); that predates this change.
    """
    import json

    data = json.loads((REPO_ROOT / "questions" / "questions.json").read_text())
    items = data if isinstance(data, list) else data.get("questions", [])
    queries = [q["reference_query"] for q in items if (q.get("reference_query") or "").strip()]
    assert queries
    for sql in queries:
        result = validate_sql(sql)
        assert result.ok or "Multiple statements" in (result.error or ""), (
            result.error,
            sql[:120],
        )


class _FakeCursor:
    def __init__(self, log: list[int], row_bytes: int = 1):
        self.log = log
        self.row_bytes = row_bytes

    async def fetch(self, n: int, *, timeout=None):
        self.log.append(n)
        return [{"v": "x" * self.row_bytes} for _ in range(n)]  # endless result


class _FakeStatement:
    def __init__(self, cursor: _FakeCursor):
        self._cursor = cursor

    def cursor(self, *_, **__):
        async def _open():
            return self._cursor

        return _open()


class _FakeConn:
    def __init__(self, row_bytes: int = 1):
        self.requested: list[int] = []
        self.row_bytes = row_bytes

    async def prepare(self, _sql, *, timeout=None):
        return _FakeStatement(_FakeCursor(self.requested, self.row_bytes))


async def test_large_result_bounded():
    conn = _FakeConn()
    records, truncated = await fetch_bounded(
        conn, "SELECT * FROM generate_series(1, 1e9)", max_rows=1000, max_bytes=10**9, timeout=5
    )
    assert sum(conn.requested) <= 1000 + 1
    assert len(records) == 1000 and truncated is True


async def test_large_result_byte_capped():
    conn = _FakeConn(row_bytes=1024)
    records, truncated = await fetch_bounded(
        conn, "SELECT big", max_rows=10_000, max_bytes=50 * 1024, timeout=5
    )
    assert truncated is True and len(records) <= 50


# ---------------------------------------------------------------------------
# V-LOCAL-8: deep nesting, long SQL, error message leaks
# ---------------------------------------------------------------------------


def test_deeply_nested_sql_is_rejected_not_500(client: TestClient):
    sql = "SELECT " + "(" * 200 + "1" + ")" * 200
    result = validate_sql(sql)
    assert result.ok is False
    r = client.post("/api/query/execute", json={"sql": sql})
    assert r.status_code == 200
    assert r.json()["success"] is False


def test_overlong_sql_rejected():
    limit = get_settings().query_max_sql_chars
    assert validate_sql("SELECT 1 " + " " * limit).ok is False


def test_sanitize_error_message_hides_server_details():
    msg = sanitize_error_message(
        'connection to server at "db.internal" (10.1.2.3), port 5432 failed: '
        'FATAL:  password authentication failed for user "alice"'
    )
    assert "db.internal" not in msg and "10.1.2.3" not in msg and "alice" not in msg
    msg = sanitize_error_message('could not open file "/home/alice/pg/data/x": denied')
    assert "/home/alice" not in msg
    # Ordinary SQL errors keep their useful identifiers.
    assert sanitize_error_message('column "user_name" does not exist') == (
        'column "user_name" does not exist'
    )


# ---------------------------------------------------------------------------
# Review follow-up (items 1-7; item 8 needs PostgreSQL, see
# test_project_roles_pg.py)
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT repeat('x', 1000000000::int)",
        "SELECT repeat('x', (1000000000))",
        "SELECT repeat('x', CAST(1000000000 AS int))",
        "SELECT repeat('x', 1000 * 1000000)",
        "SELECT repeat('x', (SELECT 1000000000))",
        "SELECT lpad('x', 1000000000::int)",
        "SELECT rpad('x', (2000000000))",
        "SELECT space(1000000000)",
    ],
)
def test_repeat_length_hidden_constants_rejected(sql: str):
    # Item 1: casts / parentheses / arithmetic / subqueries no longer hide a
    # huge constant from the length check.
    assert validate_sql(sql).ok is False


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT category_id, repeat('*', COUNT(*)::int) FROM products GROUP BY 1",
        "SELECT repeat('-', length(company_name)) FROM customers",
        "SELECT lpad(customer_id, 10, '0') FROM customers",
        "SELECT rpad('x', 20)",
    ],
)
def test_repeat_length_data_driven_allowed(sql: str):
    assert validate_sql(sql).ok is True


async def test_large_rows_fetched_in_small_batches():
    # Item 2: with 1 MB rows the executor must not ask for 500 rows at once.
    row = 1024 * 1024
    budget = 16 * row
    conn = _FakeConn(row_bytes=row)
    records, truncated = await fetch_bounded(
        conn, "SELECT repeat('x', 1000000) FROM generate_series(1, 500)",
        max_rows=1000, max_bytes=budget, timeout=5,
    )
    assert truncated is True
    assert conn.requested[0] == 1  # size unknown: one row first
    assert max(conn.requested) * row <= budget + row
    assert sum(conn.requested) * row <= 2 * budget  # never ~500 MB buffered


@pytest.mark.parametrize(
    "sql",
    [
        'SELECT U&"pg\\005fsleep"(1)',
        'SELECT u&"pg\\005fsleep"(1)',
        "SELECT U& 'x'",
        'SELECT * FROM U&"\\0070g_ls_dir"(\'.\')',
    ],
)
def test_unicode_escape_names_rejected(sql: str):
    # Item 3: PostgreSQL decodes U&"pg\005fsleep" to pg_sleep.
    assert validate_sql(sql).ok is False


def test_unparseable_sql_middle_ground():
    # Item 4: the brief's bypass stays closed ...
    for sql in [
        "SELECT ( ; COMMIT",
        "SELECT ( ; SELECT pg_sleep(5)",
        "SELEC 1",
        "SELECT ( pg_sleep(5)",
        "SELECT ( FROM t INTO x",
        "VACUUM (",
    ]:
        assert validate_sql(sql).ok is False, sql
    # ... while a single query sqlglot cannot parse reaches PostgreSQL, which
    # reports the real error/position (typo) or runs it (PG-only syntax).
    for sql in ["SELECT 1 +", "SELECT xmlparse(document '<a/>')"]:
        assert validate_sql(sql).ok is True, sql


def test_xlsx_with_understated_sizes_rejected(tmp_path: Path):
    # Item 5: directory sizes written by the uploader are not trusted.
    import struct

    data = bytearray(_xlsx_bomb(3_000_000))
    pos = 0
    while (pos := data.find(b"PK\x01\x02", pos)) >= 0:  # central directory
        name_len = struct.unpack("<H", data[pos + 28 : pos + 30])[0]
        if bytes(data[pos + 46 : pos + 46 + name_len]).endswith(b"sheet1.xml"):
            data[pos + 24 : pos + 28] = struct.pack("<I", 1000)
            local = struct.unpack("<I", data[pos + 42 : pos + 46])[0]
            data[local + 22 : local + 26] = struct.pack("<I", 1000)
        pos += 4
    path = tmp_path / "liar.xlsx"
    path.write_bytes(bytes(data))
    with zipfile.ZipFile(path) as archive:
        assert sum(i.file_size for i in archive.infolist()) < 10_000  # the lie
    started = time.perf_counter()
    with pytest.raises(ValueError):
        inspect_xlsx(path, DatasetLimits())
    assert time.perf_counter() - started < 2.0


def test_xlsx_real_bytes_counted(tmp_path: Path):
    # Honest sizes under the directory cap still get counted while reading.
    path = tmp_path / "ok.xlsx"
    path.write_bytes(_xlsx_bomb(1000))
    inspect_xlsx(path, DatasetLimits())  # small and honest: accepted


def test_upload_with_lying_xlsx_is_not_500(client: TestClient, tmp_path: Path):
    path = tmp_path / "liar.xlsx"
    data = bytearray(_xlsx_bomb(10_000))
    data[-30:-26] = b"\x00\x00\x00\x00"  # corrupt the end-of-directory record
    path.write_bytes(bytes(data))
    r = client.post(
        "/api/projects",
        data={"name": "liar"},
        files={"files": ("liar.xlsx", path.read_bytes(), "application/octet-stream")},
    )
    assert r.status_code in (400, 413), r.text


async def test_abandoned_threads_hold_their_slot():
    # Item 6: timed-out threads still count until they exit.
    from app.utils import workers

    # An earlier test abandons a sleeping thread; wait for it to exit.
    for _ in range(100):
        if workers.live_workers() == 0:
            break
        await asyncio.sleep(0.05)
    assert workers.live_workers() == 0
    for _ in range(workers.MAX_LIVE_WORKERS):
        with pytest.raises(WorkerTimeout):
            await run_in_worker(time.sleep, 0.8, timeout=0.05)
    assert workers.live_workers() == workers.MAX_LIVE_WORKERS
    with pytest.raises(workers.WorkerBusy):
        await run_in_worker(time.sleep, 0, timeout=1)
    for _ in range(50):
        if workers.live_workers() == 0:
            break
        await asyncio.sleep(0.05)
    assert workers.live_workers() == 0
    assert await run_in_worker(sum, [1, 2], timeout=1) == 3


@pytest.mark.parametrize(
    "origin,expected",
    [
        ("http://localhost:5174", 422),  # npm run dev:site / Vite fallback
        ("http://127.0.0.1:5174", 422),
        ("http://localhost:4174", 422),  # npm run preview:site
        ("http://127.0.0.1:4174", 422),
        ("http://localhost:5199", 403),  # not every port
    ],
)
def test_site_dev_and_preview_origins(client: TestClient, origin: str, expected: int):
    # Item 7.
    r = client.post("/api/questions", json={"title": "x"}, headers={"Origin": origin})
    assert r.status_code == expected


def test_roles_script_restricts_database_connect():
    # Item 8 (static part): PUBLIC loses CONNECT, app roles get it back.
    text = (REPO_ROOT / "database" / "roles.sh").read_text()
    assert "REVOKE CONNECT ON DATABASE %I FROM PUBLIC" in text
    assert "GRANT CONNECT ON DATABASE sql_practice TO sql_app" in text
    assert "GRANT CONNECT ON DATABASE northwind TO sql_readonly" in text
    init = (REPO_ROOT / "database" / "init.sh").read_text()
    assert init.count("roles.sh") >= 2  # second pass after the databases exist
