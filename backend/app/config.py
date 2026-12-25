"""Application settings loaded from environment variables."""

from functools import lru_cache
from typing import List, Set

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Practice DB (Northwind) — read-only execution
    database_url: str = (
        "postgresql+asyncpg://sql_readonly:readonly_pass@localhost:5432/northwind"
    )

    # App metadata DB
    app_database_url: str = (
        "postgresql+asyncpg://sql_app:app_pass@localhost:5432/sql_practice"
    )

    # Admin URLs for migrations / seed
    database_admin_url: str = (
        "postgresql+asyncpg://postgres:postgres@localhost:5432/northwind"
    )
    app_database_admin_url: str = (
        "postgresql+asyncpg://postgres:postgres@localhost:5432/sql_practice"
    )

    github_repository: str = ""
    github_token: str = ""
    github_branch: str = "main"
    github_questions_path: str = "questions/questions.json"
    # Local clone of Subramanya12244/northwind-sql-practice (preferred sync source)
    northwind_repo_path: str = ""

    query_timeout_seconds: int = 5
    query_max_rows: int = 1000
    # Byte budget for one result set held in memory (rough size of the values).
    # Rows past this are dropped and the result is marked truncated.
    query_max_result_mb: int = 16
    # Longest SQL text the validator will parse. Very long or deeply nested SQL
    # can exhaust the parser's recursion limit, so it is refused up front.
    query_max_sql_chars: int = 100_000
    query_max_nesting_depth: int = 64

    backend_port: int = 8000
    frontend_port: int = 5173
    # Frontend origins (also the allow-list for write requests). 5173 is
    # `npm run dev`; 5174 is `npm run dev:site` and Vite's first fallback when
    # 5173 is busy; 4174 is `npm run preview:site`. Any other port must be
    # added explicitly via CORS_ORIGINS (or TRUSTED_WRITE_ORIGINS): ports are
    # deliberately not wildcarded.
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5174,http://127.0.0.1:5174,"
        "http://localhost:4174,http://127.0.0.1:4174,"
        "http://localhost:3000"
    )
    # Host headers the API answers to. Anything else gets 400, which stops DNS
    # rebinding (a public hostname that resolves to 127.0.0.1). Comma-separated;
    # ports are ignored. Add "backend" etc. only for container-to-container use.
    allowed_hosts: str = "localhost,127.0.0.1"
    # Extra origins allowed to make state-changing requests on top of
    # CORS_ORIGINS. The API's own origin (Swagger UI at /docs) is always added.
    trusted_write_origins: str = ""
    # Size cap for non-multipart request bodies (JSON). Multipart uploads use
    # the per-feature caps below.
    max_json_body_mb: int = 20

    default_user_id: int = 1
    default_user_name: str = "local_user"

    questions_file_path: str = "../questions/questions.json"

    # ------------------------------------------------------------------
    # Multi-project datasets
    # ------------------------------------------------------------------
    # Server-level connection (database "postgres") used only to CREATE/DROP
    # project databases and their per-project owner roles. It never runs
    # uploaded content. It needs CREATEDB + CREATEROLE; it does not need to be
    # a superuser (docker-compose uses the sql_provisioner role).
    postgres_admin_url: str = (
        "postgresql+asyncpg://postgres:postgres@localhost:5432/postgres"
    )
    # Host/port used to build per-project connection URLs.
    project_db_host: str = "localhost"
    project_db_port: int = 5432
    # Uploaded files (including .sql dumps) are loaded by a throwaway
    # per-project role (NOSUPERUSER, NOCREATEDB, NOCREATEROLE, no
    # pg_execute_server_program / pg_read_server_files), never by the admin
    # connection above. The old PROJECT_DB_OWNER / PROJECT_DB_OWNER_PASSWORD
    # settings are no longer used.
    project_role_connection_limit: int = 5
    # Read-only role granted SELECT on every project database.
    project_db_readonly_user: str = "sql_readonly"
    project_db_readonly_password: str = "readonly_pass"
    # Prefix for provisioned databases, keeps them identifiable.
    project_db_prefix: str = "sqlp_"
    # Where uploaded files + generated schema.sql/seed.sql live.
    projects_root: str = "../projects"
    max_upload_mb: int = 200
    # Caps that keep a small file from expanding into a huge parse job.
    dataset_max_rows: int = 500_000
    dataset_max_columns: int = 500
    dataset_max_sheets: int = 50
    xlsx_max_unpacked_mb: int = 64
    # Above this compression ratio (and a few MB unpacked) an XLSX is treated
    # as a zip bomb. Real spreadsheets compress roughly 5-30x.
    xlsx_max_compression_ratio: int = 200
    # Wall-clock budget for parsing an upload in the worker thread.
    dataset_parse_timeout_seconds: int = 60

    # Other upload endpoints.
    max_import_mb: int = 200  # ChatGPT conversations.json
    max_markdown_upload_mb: int = 5  # question / Git Lab markdown

    # Git Practice Lab curriculum seed
    git_curriculum_path: str = "../questions/git/curriculum.json"

    # Allow QUESTIONS_FILE_PATH env override used in Docker

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def allowed_host_list(self) -> List[str]:
        return [h.strip() for h in self.allowed_hosts.split(",") if h.strip()]

    @property
    def trusted_write_origin_set(self) -> Set[str]:
        """Origins that may send POST/PUT/PATCH/DELETE.

        The frontend origins (CORS_ORIGINS), any extra TRUSTED_WRITE_ORIGINS,
        and the API's own origin so Swagger UI at /docs keeps working.
        """
        extra = [o.strip() for o in self.trusted_write_origins.split(",") if o.strip()]
        own = [
            f"http://{host}:{self.backend_port}"
            for host in self.allowed_host_list
        ]
        return {o.rstrip("/").lower() for o in [*self.cors_origin_list, *extra, *own]}

    @property
    def max_request_body_bytes(self) -> int:
        """Hard ceiling for any multipart body, a little above the largest cap."""
        largest = max(self.max_upload_mb, self.max_import_mb, self.max_markdown_upload_mb)
        return (largest + 1) * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
