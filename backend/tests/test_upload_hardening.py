"""Production closure (I2/I3): upload and network properties not covered by
test_security.py. No database: the app session is faked and provisioning is
stopped at its first step, so a 400 "stop" means parsing accepted the file.
"""

from __future__ import annotations

import io
import os
import tempfile
import warnings
import zipfile
from pathlib import Path

import pytest
import uvicorn
from fastapi.testclient import TestClient

from app.api import project_routes
from app.config import get_settings
from app.database.session import get_app_db
from app.main import app
from app.services.project_service import ProjectProvisionError, ProjectService

from test_security import _xlsx_bomb

REPO_ROOT = Path(__file__).resolve().parents[2]
STOP = "stop-before-database"


class _FakeAppDb:
    async def execute(self, *_a, **_k):
        class _R:
            def scalar_one_or_none(self):
                return None

        return _R()

    def add(self, obj):
        obj.id = 1

    async def flush(self):
        return None

    async def delete(self, _obj):
        return None


@pytest.fixture
def upload(tmp_path: Path, monkeypatch):
    """POST /api/projects with the database step replaced by a stop, and
    every staging directory recorded."""

    async def fake_db():
        yield _FakeAppDb()

    async def stop(self, database_name):
        raise ProjectProvisionError(STOP)

    staged_dirs: list[str] = []
    real_mkdtemp = tempfile.mkdtemp

    def recording_mkdtemp(*a, **k):
        d = real_mkdtemp(*a, dir=str(tmp_path / "staging"), **{x: y for x, y in k.items() if x != "dir"})
        staged_dirs.append(d)
        return d

    (tmp_path / "staging").mkdir()
    monkeypatch.setattr(ProjectService, "_create_database", stop)
    monkeypatch.setattr(project_routes.tempfile, "mkdtemp", recording_mkdtemp)
    monkeypatch.setattr(get_settings(), "projects_root", str(tmp_path / "projects"))
    app.dependency_overrides[get_app_db] = fake_db
    client = TestClient(app, base_url="http://localhost")

    def post(*files: tuple[str, bytes, str]):
        return client.post(
            "/api/projects",
            data={"name": "hardening"},
            files=[("files", f) for f in files],
        )

    post.staged_dirs = staged_dirs  # type: ignore[attr-defined]
    yield post
    app.dependency_overrides.pop(get_app_db, None)


def _xlsx_with(extra: dict[str, bytes], symlink: bool = False) -> bytes:
    buf = io.BytesIO(_xlsx_bomb(5))
    with warnings.catch_warnings(), zipfile.ZipFile(buf, "a") as archive:
        warnings.simplefilter("ignore")  # "Duplicate name" is the point of one case
        for name, data in extra.items():
            archive.writestr(name, data)
        if symlink:
            info = zipfile.ZipInfo("xl/link")
            info.create_system = 3
            info.external_attr = 0o120777 << 16  # a symlink entry pointing at /etc/passwd
            archive.writestr(info, "/etc/passwd")
    return buf.getvalue()


def _zip_bytes() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        archive.writestr("inner.csv", "id\n1\n")
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Uploads
# ---------------------------------------------------------------------------


def test_duplicate_file_names_refused(upload):
    # Before the fix the second a.csv silently replaced the first on disk and
    # was then loaded twice.
    r = upload(("a.csv", b"id\n1\n", "text/csv"), ("A.csv", b"other\n9\n", "text/csv"))
    assert r.status_code == 400
    assert "Two files are named" in r.json()["detail"]


def test_invalid_encoding_is_a_400(upload):
    r = upload(("bad.csv", b"id,name\n1,\xff\xfe\xfa\n", "text/csv"))
    assert r.status_code == 400
    assert "Could not read the upload" in r.json()["detail"]


def test_oversized_csv_field_is_a_400(upload):
    r = upload(("big.csv", b"id,blob\n1," + b"x" * 300_000 + b"\n", "text/csv"))
    assert r.status_code == 400
    assert "field limit" in r.json()["detail"]


def test_mime_and_extension_mismatch(upload):
    # The extension decides the parser; the declared MIME type is ignored.
    assert upload(("z.csv", _zip_bytes(), "text/csv")).status_code == 400
    r = upload(("t.xlsx", b"id\n1\n", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
    assert r.status_code == 400 and "not a valid .xlsx" in r.json()["detail"]
    r = upload(("ok.csv", b"id\n1\n", "application/x-msdownload"))
    assert r.status_code == 400 and r.json()["detail"] == STOP  # parsed as CSV
    assert upload(("run.exe", b"MZ", "text/csv")).status_code == 400


@pytest.mark.parametrize(
    "label, data",
    [
        ("nested archive", _xlsx_with({"xl/media/inner.zip": _zip_bytes()})),
        ("absolute and parent paths", _xlsx_with({"/tmp/dataforge_abs.xml": b"<a/>", "../../dataforge_up.xml": b"<a/>"})),
        ("symlink entry", _xlsx_with({}, symlink=True)),
        ("duplicate entries", _xlsx_with({"xl/worksheets/sheet1.xml": b"<bad/>"})),
    ],
)
def test_xlsx_entries_are_never_extracted(upload, tmp_path: Path, label: str, data: bytes):
    """Workbook parts are read in memory (openpyxl / zipfile.open), never
    extracted, so entry names cannot write files anywhere."""
    r = upload((f"{label.replace(' ', '_')}.xlsx", data, "application/octet-stream"))
    assert r.status_code in (400, 413), (label, r.status_code, r.text)
    assert not Path("/tmp/dataforge_abs.xml").exists()
    assert not (tmp_path.parent / "dataforge_up.xml").exists()
    assert all(not os.path.exists(d) for d in upload.staged_dirs)


def test_path_in_file_name_is_stripped(upload, tmp_path: Path):
    r = upload(("../../escape.csv", b"id\n1\n", "text/csv"))
    assert r.status_code == 400 and r.json()["detail"] == STOP
    assert not (tmp_path / "escape.csv").exists()


def test_staging_directory_removed_after_every_failure(upload):
    upload(("a.csv", b"id\n1\n", "text/csv"))  # stops at the database step
    upload(("bad.csv", b"\xff\xfe", "text/csv"))  # parse error
    upload(("t.xlsx", b"nope", "application/octet-stream"))  # bad workbook
    upload(("a.csv", b"id\n1\n", "text/csv"), ("a.csv", b"id\n1\n", "text/csv"))  # duplicate
    assert len(upload.staged_dirs) == 4
    assert [d for d in upload.staged_dirs if os.path.exists(d)] == []


# ---------------------------------------------------------------------------
# Network
# ---------------------------------------------------------------------------


@pytest.fixture
def client() -> TestClient:
    return TestClient(app, base_url="http://localhost")


def test_cors_preflight_allows_only_listed_origins(client: TestClient):
    ok = client.options(
        "/api/projects",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"},
    )
    assert ok.status_code == 200
    assert ok.headers["access-control-allow-origin"] == "http://localhost:5173"
    bad = client.options(
        "/api/projects",
        headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert bad.status_code == 400
    assert "access-control-allow-origin" not in bad.headers


def test_host_check_refuses_unlisted_and_ipv6_literal(client: TestClient):
    assert client.get("/health", headers={"Host": "localhost:8000"}).status_code == 200
    assert client.get("/health", headers={"Host": "evil.example"}).status_code == 400
    # [::1] is not in the default ALLOWED_HOSTS: an IPv6 loopback URL is refused
    # unless an operator adds it.
    assert client.get("/health", headers={"Host": "[::1]:8000"}).status_code == 400


def test_local_run_binds_loopback():
    assert uvicorn.Config(app).host == "127.0.0.1"  # uvicorn's default
    readme = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
    assert "uvicorn app.main:app --reload --host 127.0.0.1 --port 8000" in readme
    assert "--host 0.0.0.0" not in readme
