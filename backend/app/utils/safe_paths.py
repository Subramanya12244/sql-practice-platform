"""Path and URL helpers for writing question docs into a repository.

Question docs are written to `<repo>/<folder>/<file>.md|.sql` locally and to
`/repos/<owner>/<repo>/contents/<folder>/<file>` on GitHub. The folder comes
from user input (folder_category), so without checks "../escape" wrote
outside the repository and "../../../../repos/x/OTHER/contents" pointed the
GitHub API at a different repository.
"""

from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import quote

FOLDER_RE = re.compile(r"^[A-Za-z0-9_-]+$")
# File names synced from an existing repo can contain spaces or brackets, so
# this is wider than FOLDER_RE; it still has no '/', '\\' or leading '.'.
FILE_RE = re.compile(r"^[A-Za-z0-9_(),&+-][A-Za-z0-9 _.(),&+-]*$")
REPO_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
FOLDER_PATTERN = FOLDER_RE.pattern


class UnsafePathError(ValueError):
    """A path or name would leave the repository or target another repo."""


def validate_folder_name(name: str) -> str:
    if not isinstance(name, str) or not FOLDER_RE.match(name):
        raise UnsafePathError(
            "Folder names may only contain letters, digits, '_' and '-'."
        )
    return name


def safe_repo_relpath(rel: str) -> str:
    """Validate a repo-relative docs path like '05_CTE/Q12_Title.md'.

    Every directory segment must match FOLDER_RE and the file name FILE_RE, so
    there is no '..', no absolute path, no backslash and no URL syntax.
    """
    if not isinstance(rel, str) or not rel or rel.startswith("/") or "\\" in rel:
        raise UnsafePathError("Docs path must be a relative path inside the repository.")
    parts = rel.split("/")
    *folders, filename = parts
    for folder in folders:
        validate_folder_name(folder)
    if not FILE_RE.match(filename):
        raise UnsafePathError("Docs file name contains unsupported characters.")
    return rel


def resolve_inside(root: Path, rel: str) -> Path:
    """Join `rel` onto `root` and prove the result stays inside `root`."""
    safe_repo_relpath(rel)
    base = root.resolve()
    target = (base / rel).resolve()
    if not target.is_relative_to(base):
        raise UnsafePathError("Docs path resolves outside the repository.")
    return target


def _check_repo(repo: str) -> str:
    if not REPO_RE.match(repo or "") or any(p in (".", "..") for p in repo.split("/")):
        raise UnsafePathError("GITHUB_REPOSITORY must look like 'owner/repo'.")
    return repo


def github_contents_url(repo: str, rel: str) -> str:
    """GitHub contents API URL for writing docs (strict path rules)."""
    _check_repo(repo)
    safe_repo_relpath(rel)
    encoded = "/".join(quote(segment, safe="") for segment in rel.split("/"))
    return f"https://api.github.com/repos/{repo}/contents/{encoded}"


def github_read_url(repo: str, rel: str) -> str:
    """GitHub contents API URL for reading a path listed by the repo's tree.

    Tree paths come from the configured repository itself, so any file name is
    accepted, but '.'/'..' segments are refused and every segment is
    percent-encoded so the path cannot change the API route.
    """
    _check_repo(repo)
    parts = (rel or "").split("/")
    if not rel or rel.startswith("/") or any(p in ("", ".", "..") for p in parts):
        raise UnsafePathError("Repository path is not a plain relative path.")
    encoded = "/".join(quote(p, safe="") for p in parts)
    return f"https://api.github.com/repos/{repo}/contents/{encoded}"
