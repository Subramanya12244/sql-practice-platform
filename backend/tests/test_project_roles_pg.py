"""V-LOCAL-1: uploaded .sql dumps must not run with superuser rights.

Needs a real, disposable PostgreSQL server. Set:

  DATAFORGE_TEST_PG_ADMIN_URL   provisioning URL, e.g.
      postgresql://postgres:pw@127.0.0.1:55433/postgres  (superuser), or
      postgresql://sql_provisioner:pw@127.0.0.1:55433/postgres (roles.sh)
  DATAFORGE_TEST_PG_READONLY_PASSWORD   optional: sql_readonly's password, to
      also check the editor can query the loaded project.

Without DATAFORGE_TEST_PG_ADMIN_URL the tests are skipped. Never point this
at a database you care about: it creates and drops databases and roles.
"""

from __future__ import annotations

import os
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlparse

import asyncpg
import pandas as pd
import pytest

from app.config import get_settings
from app.services.project_service import ProjectService, _dsn
from app.services.query_executor import QueryExecutor

ADMIN_URL = os.environ.get("DATAFORGE_TEST_PG_ADMIN_URL", "")
READONLY_PASSWORD = os.environ.get("DATAFORGE_TEST_PG_READONLY_PASSWORD", "")

pytestmark = pytest.mark.skipif(
    not ADMIN_URL, reason="DATAFORGE_TEST_PG_ADMIN_URL not set (needs a throwaway PostgreSQL)"
)


class _FakeResult:
    def scalar_one_or_none(self):
        return None


class _FakeAppDb:
    """Stands in for the app metadata session; only what create_from_upload uses."""

    async def execute(self, *_a, **_k):
        return _FakeResult()

    def add(self, obj):
        if getattr(obj, "id", None) is None:
            obj.id = 1

    async def flush(self):
        return None

    async def delete(self, _obj):
        return None


@pytest.fixture
def service(tmp_path: Path, monkeypatch) -> ProjectService:
    parsed = urlparse(ADMIN_URL.replace("+asyncpg", ""))
    settings = get_settings()
    monkeypatch.setattr(settings, "postgres_admin_url", ADMIN_URL)
    monkeypatch.setattr(settings, "project_db_host", parsed.hostname or "127.0.0.1")
    monkeypatch.setattr(settings, "project_db_port", parsed.port or 5432)
    monkeypatch.setattr(settings, "projects_root", str(tmp_path / "projects"))
    monkeypatch.setattr(settings, "project_db_prefix", "sqlp_sectest_")
    if READONLY_PASSWORD:
        monkeypatch.setattr(settings, "project_db_readonly_user", "sql_readonly")
        monkeypatch.setattr(settings, "project_db_readonly_password", READONLY_PASSWORD)
    return ProjectService(_FakeAppDb())  # type: ignore[arg-type]


async def _admin():
    return await asyncpg.connect(_dsn(ADMIN_URL))


async def test_dump_cannot_run_program(service: ProjectService, tmp_path: Path):
    dump = tmp_path / "evil.sql"
    dump.write_text(
        "CREATE TABLE t (line text);\n"
        "COPY t FROM PROGRAM 'id';\n",
        encoding="utf-8",
    )
    database = service.database_name_for("evil")
    role = service.loader_role_for(database)
    try:
        result = await service.create_from_upload(
            name="evil", description="", saved_files=[dump]
        )
        # The dump fails as a whole (one implicit transaction) with a
        # permission error; the project itself is still created.
        assert any("evil.sql failed to run" in w for w in result["warnings"])
        joined = " ".join(result["warnings"]).lower()
        assert "permission denied" in joined or "superuser" in joined, joined

        conn = await asyncpg.connect(
            _dsn(ADMIN_URL).rsplit("/", 1)[0] + f"/{database}"
        )
        try:
            exists = await conn.fetchval("SELECT to_regclass('public.t') IS NOT NULL")
            rows = await conn.fetchval("SELECT count(*) FROM t") if exists else 0
            assert rows == 0
        finally:
            await conn.close()

        admin = await _admin()
        try:
            info = await admin.fetchrow(
                "SELECT rolsuper, rolcreatedb, rolcreaterole, rolcanlogin, "
                "pg_has_role(oid, 'pg_execute_server_program', 'MEMBER') AS can_exec, "
                "pg_has_role(oid, 'pg_read_server_files', 'MEMBER') AS can_read "
                "FROM pg_roles WHERE rolname = $1",
                role,
            )
            owner = await admin.fetchval(
                "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = $1",
                database,
            )
        finally:
            await admin.close()
        assert info is not None
        assert info["rolsuper"] is False
        assert info["rolcreatedb"] is False and info["rolcreaterole"] is False
        assert info["can_exec"] is False and info["can_read"] is False
        # Locked after loading: it never logs in again.
        assert info["rolcanlogin"] is False
        assert owner == role
    finally:
        await service._drop_database(database)

    admin = await _admin()
    try:
        assert await admin.fetchval("SELECT 1 FROM pg_roles WHERE rolname = $1", role) is None
        assert (
            await admin.fetchval("SELECT 1 FROM pg_database WHERE datname = $1", database)
            is None
        )
    finally:
        await admin.close()


async def test_legit_upload_still_loads(service: ProjectService, tmp_path: Path):
    csv = tmp_path / "customers.csv"
    pd.DataFrame({"customer_id": [1, 2, 3], "name": ["a", "b", "c"]}).to_csv(csv, index=False)
    dump = tmp_path / "extra.sql"
    dump.write_text(
        "CREATE TABLE regions (id int PRIMARY KEY, name text);\n"
        "INSERT INTO regions VALUES (1, 'north'), (2, 'south');\n",
        encoding="utf-8",
    )
    database = service.database_name_for("legit")
    try:
        result = await service.create_from_upload(
            name="legit", description="", saved_files=[csv, dump]
        )
        assert result["warnings"] == []
        assert result["project"].row_count == 3

        if READONLY_PASSWORD:
            url = service.readonly_url(database)
            ok = await QueryExecutor(url).execute(
                "SELECT (SELECT count(*) FROM customers) AS c, "
                "(SELECT count(*) FROM regions) AS r"
            )
            assert ok.success, ok.message
            assert ok.rows == [[3, 2]]
            # Server-side cursor + row cap against a real server. (A set-
            # returning function in the select list streams; in FROM it is
            # materialised server-side first and only statement_timeout helps.)
            big = await QueryExecutor(url).execute("SELECT generate_series(1, 100000000) AS g")
            assert big.success and big.truncated
            assert big.row_count == get_settings().query_max_rows
    finally:
        await service._drop_database(database)


async def test_loader_role_cannot_connect_elsewhere(service: ProjectService, tmp_path: Path):
    """Review item 8: after database/roles.sh, a project role has CONNECT only
    on its own database, and the app's own roles still connect to theirs."""
    admin = await _admin()
    try:
        present = {
            r["datname"]
            for r in await admin.fetch(
                "SELECT datname FROM pg_database WHERE datname IN ('northwind', 'sql_practice')"
            )
        }
    finally:
        await admin.close()
    if present != {"northwind", "sql_practice"}:
        pytest.skip("run database/roles.sh on a cluster with northwind + sql_practice")

    csv = tmp_path / "items.csv"
    pd.DataFrame({"id": [1]}).to_csv(csv, index=False)
    database = service.database_name_for("iso")
    role = service.loader_role_for(database)
    try:
        await service.create_from_upload(name="iso", description="", saved_files=[csv])
        admin = await _admin()
        try:
            can = {
                r["datname"]: r["ok"]
                for r in await admin.fetch(
                    "SELECT datname, has_database_privilege($1, datname, 'CONNECT') AS ok "
                    "FROM pg_database WHERE NOT datistemplate",
                    role,
                )
            }
        finally:
            await admin.close()
        assert can[database] is True
        assert can["sql_practice"] is False and can["northwind"] is False
        assert can["postgres"] is False
    finally:
        await service._drop_database(database)

    app_password = os.environ.get("DATAFORGE_TEST_PG_APP_PASSWORD", "")
    base = urlparse(ADMIN_URL.replace("+asyncpg", ""))
    host, port = base.hostname, base.port
    if app_password:
        conn = await asyncpg.connect(
            user="sql_app", password=app_password, host=host, port=port, database="sql_practice"
        )
        await conn.close()
    if READONLY_PASSWORD:
        conn = await asyncpg.connect(
            user="sql_readonly", password=READONLY_PASSWORD, host=host, port=port,
            database="northwind",
        )
        await conn.close()


async def test_unicode_escape_bypass_is_real_and_refused():
    """Review item 3: PostgreSQL decodes U&"pg\\005fsleep" to pg_sleep, and the
    validator refuses it."""
    from app.utils.sql_validator import validate_sql

    sql = 'SELECT U&"pg\\005fsleep"(0)::text AS r'
    admin = await _admin()
    try:
        assert await admin.fetchval(sql) == ""  # pg_sleep ran (returns void)
    finally:
        await admin.close()
    assert validate_sql(sql).ok is False


async def test_unparseable_sql_gets_postgres_error(service: ProjectService, tmp_path: Path):
    """Review item 4: SQL sqlglot cannot parse reaches PostgreSQL (read-only
    role, READ ONLY transaction) and the learner sees PostgreSQL's error."""
    if not READONLY_PASSWORD:
        pytest.skip("needs DATAFORGE_TEST_PG_READONLY_PASSWORD")
    csv = tmp_path / "t.csv"
    pd.DataFrame({"id": [1]}).to_csv(csv, index=False)
    database = service.database_name_for("parse")
    try:
        await service.create_from_upload(name="parse", description="", saved_files=[csv])
        url = service.readonly_url(database)
        typo = await QueryExecutor(url).execute("SELECT 1 +")
        assert typo.success is False and typo.error_type == "SQL_ERROR"
        assert "syntax error" in (typo.message or "")
        pg_only = await QueryExecutor(url).execute("SELECT xmlparse(document '<a/>') AS x")
        assert pg_only.error_type != "FORBIDDEN"
    finally:
        await service._drop_database(database)
