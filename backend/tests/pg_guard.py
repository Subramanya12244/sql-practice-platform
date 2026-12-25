"""Safety guard for the tests that create and drop PostgreSQL databases and roles.

Those tests run only against a disposable server named explicitly in
DATAFORGE_TEST_PG_ADMIN_URL. The guard runs before anything destructive and
refuses:

- no URL: the tests skip (there is no fallback to any configured database);
- a URL that is not postgresql://, not on a loopback host, or on port 5432
  (the default port of a developer's own server);
- a maintenance database other than "postgres";
- the same server as any database URL the app itself is configured with;
- missing DATAFORGE_TEST_PG_DISPOSABLE=yes (the operator's statement that the
  server may be wiped);
- at run time: a server whose port differs from the URL, or that already holds
  project databases (prefix "sqlp_") other than the tests' own "sqlp_sectest_"
  ones, which means it is somebody's working server.
"""

from __future__ import annotations

import os
from typing import Iterable, Mapping
from urllib.parse import urlparse

ENV_URL = "DATAFORGE_TEST_PG_ADMIN_URL"
ENV_DISPOSABLE = "DATAFORGE_TEST_PG_DISPOSABLE"
TEST_PREFIX = "sqlp_sectest_"
PROJECT_PREFIX = "sqlp_"
DEV_PORT = 5432
LOOPBACK = {"127.0.0.1", "localhost", "::1"}
MAINTENANCE_DB = "postgres"


def _server(url: str) -> tuple[str, int]:
    p = urlparse(url.replace("+asyncpg", ""))
    host = (p.hostname or "").lower()
    if host == "localhost":
        host = "127.0.0.1"
    return host, p.port or DEV_PORT


def validate_admin_url(
    url: str,
    env: Mapping[str, str] | None = None,
    app_urls: Iterable[str] = (),
) -> list[str]:
    """Every reason `url` must not be used. Empty means it may be used."""
    env = os.environ if env is None else env
    problems: list[str] = []
    p = urlparse(url.replace("+asyncpg", ""))
    if p.scheme not in ("postgresql", "postgres"):
        problems.append(f"{ENV_URL} must be a postgresql:// URL")
    host = (p.hostname or "").lower()
    if host not in LOOPBACK:
        problems.append(f"host {host or '(none)'} is not a loopback address")
    port = p.port or DEV_PORT
    if port == DEV_PORT:
        problems.append(
            f"port {DEV_PORT} is the default port of a developer's own server; "
            "start a throwaway cluster on another port"
        )
    database = (p.path or "/").lstrip("/")
    if database != MAINTENANCE_DB:
        problems.append(f"connect to the '{MAINTENANCE_DB}' maintenance database, not '{database or '(none)'}'")
    target = _server(url)
    for other in app_urls:
        if other and _server(other) == target:
            problems.append("the URL points at the same server as the app's configured databases")
            break
    if env.get(ENV_DISPOSABLE, "").lower() != "yes":
        problems.append(f"set {ENV_DISPOSABLE}=yes to confirm the server is disposable")
    return problems


def validate_server(server_port: int, url_port: int, databases: Iterable[str]) -> list[str]:
    """Checks made on a live connection, still before anything is created or dropped."""
    problems: list[str] = []
    if server_port != url_port:
        problems.append(f"server reports port {server_port}, URL says {url_port}")
    if server_port == DEV_PORT:
        problems.append(f"server runs on port {DEV_PORT}")
    foreign = sorted(d for d in databases if d.startswith(PROJECT_PREFIX) and not d.startswith(TEST_PREFIX))
    if foreign:
        problems.append(
            "server already holds project databases (" + ", ".join(foreign[:5]) + "); "
            "it is not a throwaway test server"
        )
    return problems


def app_database_urls(settings) -> list[str]:
    """The URLs the app is configured with (environment or .env), for the same-server check."""
    return [
        getattr(settings, name, "")
        for name in ("database_url", "app_database_url", "database_admin_url", "app_database_admin_url", "postgres_admin_url")
    ]
