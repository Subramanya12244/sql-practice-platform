"""The PostgreSQL test guard refuses unsafe servers before anything destructive (no database needed)."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pg_guard

OK_ENV = {pg_guard.ENV_DISPOSABLE: "yes"}
GOOD = "postgresql://postgres:pw@127.0.0.1:55441/postgres"
BACKEND = Path(__file__).resolve().parents[1]


def test_a_throwaway_loopback_server_is_accepted():
    assert pg_guard.validate_admin_url(GOOD, env=OK_ENV) == []
    assert pg_guard.validate_admin_url(GOOD.replace("postgresql://", "postgresql+asyncpg://"), env=OK_ENV) == []
    assert pg_guard.validate_server(55441, 55441, ["postgres", "northwind", "sqlp_sectest_x"]) == []


def test_refuses_the_developer_default_port_and_remote_hosts():
    assert any("5432" in p for p in pg_guard.validate_admin_url("postgresql://u:p@localhost:5432/postgres", env=OK_ENV))
    assert any("5432" in p for p in pg_guard.validate_admin_url("postgresql://u:p@localhost/postgres", env=OK_ENV))
    assert any("loopback" in p for p in pg_guard.validate_admin_url("postgresql://u:p@db.example.com:55441/postgres", env=OK_ENV))
    assert any("postgresql://" in p for p in pg_guard.validate_admin_url("mysql://u:p@127.0.0.1:55441/postgres", env=OK_ENV))


def test_refuses_other_databases_and_missing_confirmation():
    assert any("maintenance" in p for p in pg_guard.validate_admin_url(GOOD.replace("/postgres", "/sql_practice"), env=OK_ENV))
    assert any(pg_guard.ENV_DISPOSABLE in p for p in pg_guard.validate_admin_url(GOOD, env={}))


def test_refuses_the_apps_own_server():
    app = ["postgresql+asyncpg://sql_app:x@localhost:55441/sql_practice"]
    assert any("same server" in p for p in pg_guard.validate_admin_url(GOOD, env=OK_ENV, app_urls=app))
    assert pg_guard.validate_admin_url(GOOD, env=OK_ENV, app_urls=["postgresql://a:b@localhost:5432/x"]) == []


def test_refuses_a_server_that_holds_real_projects_or_lies_about_its_port():
    assert any("project databases" in p for p in pg_guard.validate_server(55441, 55441, ["postgres", "sqlp_sales"]))
    assert any("reports port" in p for p in pg_guard.validate_server(5432, 55441, []))


def test_the_pg_suite_fails_closed_on_an_unsafe_url():
    """The real refusal path: pointed at port 5432, the destructive suite fails before connecting (it does not skip)."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("DATAFORGE_TEST_PG_")}
    env.update({
        "DATAFORGE_TEST_PG_ADMIN_URL": "postgresql://postgres:never-used@127.0.0.1:5432/postgres",
        "DATAFORGE_TEST_PG_DISPOSABLE": "yes",
        "PYTHONDONTWRITEBYTECODE": "1",
    })
    r = subprocess.run(
        [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests/test_project_roles_pg.py"],
        cwd=BACKEND, env=env, capture_output=True, text=True, timeout=120,
    )
    out = r.stdout + r.stderr
    assert r.returncode != 0, out
    assert "Refusing to run PostgreSQL tests" in out and "port 5432" in out, out
    assert " passed" not in out.splitlines()[-1], out
