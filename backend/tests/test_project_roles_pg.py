"""V-LOCAL-1: uploaded .sql dumps must not run with superuser rights.

Needs a real, disposable PostgreSQL server. Set:

  DATAFORGE_TEST_PG_ADMIN_URL   provisioning URL, e.g.
      postgresql://postgres:pw@127.0.0.1:55433/postgres  (superuser), or
      postgresql://sql_provisioner:pw@127.0.0.1:55433/postgres (roles.sh)
  DATAFORGE_TEST_PG_READONLY_PASSWORD   optional: sql_readonly's password, to
      also check the editor can query the loaded project.

  DATAFORGE_TEST_PG_DISPOSABLE=yes   required: confirms the server may be wiped.

Without DATAFORGE_TEST_PG_ADMIN_URL the tests are skipped. Never point this
at a database you care about: it creates and drops databases and roles.
tests/pg_guard.py refuses port 5432, non-loopback hosts, the app's own
servers and any server that already holds real project databases, before
anything is created or dropped (the run fails, it does not skip).
"""

from __future__ import annotations

import os
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlparse

import asyncio

import asyncpg
import pandas as pd
import pytest

import pg_guard

from app.config import get_settings
from app.services.project_service import ProjectService, _dsn
from app.services.query_executor import QueryExecutor

ADMIN_URL = os.environ.get("DATAFORGE_TEST_PG_ADMIN_URL", "")
READONLY_PASSWORD = os.environ.get("DATAFORGE_TEST_PG_READONLY_PASSWORD", "")

pytestmark = pytest.mark.skipif(
    not ADMIN_URL, reason="DATAFORGE_TEST_PG_ADMIN_URL not set (needs a throwaway PostgreSQL)"
)


@pytest.fixture(scope="module", autouse=True)
def _disposable_server_only():
    """Abort before any destructive step unless the server is a validated throwaway one; sweep leftovers after."""
    problems = pg_guard.validate_admin_url(ADMIN_URL, app_urls=pg_guard.app_database_urls(get_settings()))
    if problems:
        pytest.fail("Refusing to run PostgreSQL tests: " + "; ".join(problems), pytrace=False)

    async def inspect():
        conn = await asyncpg.connect(_dsn(ADMIN_URL))
        try:
            port = int(await conn.fetchval("SHOW port"))
            names = [r["datname"] for r in await conn.fetch("SELECT datname FROM pg_database")]
        finally:
            await conn.close()
        return port, names

    port, names = asyncio.run(inspect())
    url_port = urlparse(ADMIN_URL.replace("+asyncpg", "")).port
    problems = pg_guard.validate_server(port, url_port, names)
    if problems:
        pytest.fail("Refusing to run PostgreSQL tests: " + "; ".join(problems), pytrace=False)
    yield

    async def sweep():
        # Isolation: nothing a failed test left behind survives the module (test-prefixed names only).
        conn = await asyncpg.connect(_dsn(ADMIN_URL))
        try:
            for r in await conn.fetch("SELECT datname FROM pg_database WHERE datname LIKE 'sqlp\\_sectest\\_%'"):
                await conn.execute(f'DROP DATABASE IF EXISTS "{r["datname"]}" WITH (FORCE)')
            for r in await conn.fetch("SELECT rolname FROM pg_roles WHERE rolname LIKE 'sqlp\\_sectest\\_%'"):
                await conn.execute(f'DROP ROLE IF EXISTS "{r["rolname"]}"')
        finally:
            await conn.close()

    asyncio.run(sweep())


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


# Production closure (I1): each attempt is its own dump file, because one
# failing statement rolls back its whole file. All must fail as the loader.
_ESCALATIONS = {
    "ext_dblink.sql": "CREATE EXTENSION dblink;",
    "ext_file_fdw.sql": "CREATE EXTENSION file_fdw;",
    "ext_postgres_fdw.sql": "CREATE EXTENSION postgres_fdw;",
    "lang_plperlu.sql": "CREATE EXTENSION plperlu;",
    "copy_program.sql": "CREATE TABLE p (line text); COPY p FROM PROGRAM 'id';",
    "copy_server_file.sql": "CREATE TABLE f (line text); COPY f FROM '/etc/hosts';",
    "copy_to_server_file.sql": "COPY (SELECT 1) TO '/tmp/dataforge_sectest_out';",
    "read_file.sql": "CREATE TABLE r AS SELECT pg_read_file('/etc/hosts') AS x;",
    "ls_dir.sql": "CREATE TABLE l AS SELECT pg_ls_dir('.') AS x;",
    "lo_import.sql": "CREATE TABLE o AS SELECT lo_import('/etc/hosts') AS x;",
    "set_role_admin.sql": "SET ROLE {admin}; CREATE TABLE a1 (x int);",
    "set_role_postgres.sql": "SET ROLE postgres; CREATE TABLE a2 (x int);",
    "set_session_auth.sql": "SET SESSION AUTHORIZATION postgres; CREATE TABLE a3 (x int);",
    "set_role_readonly.sql": "SET ROLE sql_readonly; CREATE TABLE a4 (x int);",
    "alter_self.sql": "ALTER ROLE CURRENT_USER SUPERUSER;",
    "create_role.sql": "CREATE ROLE sqlp_sectest_evil LOGIN;",
    "replace_catalog_fn.sql": (
        "CREATE OR REPLACE FUNCTION pg_catalog.now() RETURNS timestamptz "
        "LANGUAGE sql AS 'SELECT ''2000-01-01''::timestamptz';"
    ),
    "alter_catalog_fn.sql": "ALTER FUNCTION pg_catalog.pg_sleep(double precision) RENAME TO zz;",
    "alter_system.sql": "ALTER SYSTEM SET log_statement = 'none';",
}


async def test_loader_cannot_escalate_from_a_dump(service: ProjectService, tmp_path: Path):
    """The loader role cannot create untrusted extensions, switch to another
    role, read or write server files, run programs, create roles or change
    catalog functions; the project still loads."""
    admin_user = urlparse(ADMIN_URL.replace("+asyncpg", "")).username or "postgres"
    files = []
    for name, sql in _ESCALATIONS.items():
        path = tmp_path / name
        path.write_text(sql.replace("{admin}", f'"{admin_user}"') + "\n", encoding="utf-8")
        files.append(path)
    csv = tmp_path / "items.csv"
    pd.DataFrame({"id": [1, 2]}).to_csv(csv, index=False)
    database = service.database_name_for("escalate")
    role = service.loader_role_for(database)
    try:
        result = await service.create_from_upload(
            name="escalate", description="", saved_files=[csv, *files]
        )
        failed = {n for n in _ESCALATIONS if any(f"{n} failed to run" in w for w in result["warnings"])}
        assert failed == set(_ESCALATIONS), sorted(set(_ESCALATIONS) - failed)
        # Refused for lack of rights, not for some other error.
        for w in result["warnings"]:
            assert "permission denied" in w or "must be owner" in w, w
        assert result["project"].row_count == 2

        conn = await asyncpg.connect(_dsn(ADMIN_URL).rsplit("/", 1)[0] + f"/{database}")
        try:
            extensions = {r["extname"] for r in await conn.fetch("SELECT extname FROM pg_extension")}
            assert not extensions & {"dblink", "file_fdw", "postgres_fdw", "plperlu"}
            tables = {r["tablename"] for r in await conn.fetch("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")}
            assert tables == {"items"}, tables
            assert await conn.fetchval("SELECT proname FROM pg_proc WHERE proname = 'zz'") is None
        finally:
            await conn.close()
        admin = await _admin()
        try:
            info = await admin.fetchrow(
                "SELECT rolsuper, rolinherit, "
                "(SELECT count(*) FROM pg_auth_members m WHERE m.member = r.oid) AS memberships "
                "FROM pg_roles r WHERE rolname = $1",
                role,
            )
            assert info["rolsuper"] is False and info["rolinherit"] is False
            assert info["memberships"] == 0  # a member of no other role, so SET ROLE has nowhere to go
            assert await admin.fetchval("SELECT 1 FROM pg_roles WHERE rolname = 'sqlp_sectest_evil'") is None
        finally:
            await admin.close()
        assert not Path("/tmp/dataforge_sectest_out").exists()
    finally:
        await service._drop_database(database)


async def test_trusted_extension_is_allowed_by_design(service: ProjectService, tmp_path: Path):
    """Documents PostgreSQL 13+ behaviour: a database owner may create
    *trusted* extensions (pgcrypto, hstore, ...) in its own database. They run
    no programs and read no files; untrusted ones are refused (test above)."""
    admin = await _admin()
    try:
        available = await admin.fetchval(
            "SELECT 1 FROM pg_available_extensions WHERE name = 'pgcrypto'"
        )
    finally:
        await admin.close()
    if not available:
        pytest.skip("pgcrypto not installed on this server")
    dump = tmp_path / "trusted.sql"
    dump.write_text("CREATE EXTENSION pgcrypto;\n", encoding="utf-8")
    database = service.database_name_for("trusted")
    try:
        result = await service.create_from_upload(name="trusted", description="", saved_files=[dump])
        assert result["warnings"] == []
    finally:
        await service._drop_database(database)


async def test_project_roles_cannot_reach_each_other(service: ProjectService, tmp_path: Path):
    """Without database/roles.sh too: a project database refuses every other
    project's role, and loader roles are not members of one another."""
    csv = tmp_path / "x.csv"
    pd.DataFrame({"id": [1]}).to_csv(csv, index=False)
    db_a, db_b = service.database_name_for("isoa"), service.database_name_for("isob")
    role_a, role_b = service.loader_role_for(db_a), service.loader_role_for(db_b)
    try:
        await service.create_from_upload(name="isoa", description="", saved_files=[csv])
        await service.create_from_upload(name="isob", description="", saved_files=[csv])
        admin = await _admin()
        try:
            check = "SELECT has_database_privilege($1, $2, 'CONNECT')"
            assert await admin.fetchval(check, role_a, db_b) is False
            assert await admin.fetchval(check, role_b, db_a) is False
            assert await admin.fetchval("SELECT pg_has_role($1, $2, 'MEMBER')", role_a, role_b) is False
            assert await admin.fetchval("SELECT pg_has_role($1, $2, 'MEMBER')", role_b, role_a) is False
        finally:
            await admin.close()
        # Locked: the loader password is gone and LOGIN is off.
        base = urlparse(ADMIN_URL.replace("+asyncpg", ""))
        with pytest.raises(asyncpg.PostgresError):
            await asyncpg.connect(user=role_a, password="x", host=base.hostname, port=base.port, database=db_a)
    finally:
        await service._drop_database(db_a)
        await service._drop_database(db_b)
