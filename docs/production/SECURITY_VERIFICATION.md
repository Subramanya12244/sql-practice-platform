# Security verification (production closure, agent B2)

Date: 2026-12-25. Worktree `sql-practice-platform-auditfix`, branch `integrate/sec-reg`, base `2e52b5b` (the deployed build).
Nothing here is committed or deployed.

Each finding has one of these labels:

- **[runtime]**: verified by running the real software (a real PostgreSQL 16 server, a real uvicorn process, real audit tools).
- **[test]**: verified by an automated test that fakes the network (GitHub REST, Supabase Auth) or the database session.
- **[review]**: read from the code or from documentation. Not executed.
- **[uncertain]**: a statement about GitHub or Supabase that this session did not check. Confirm it before relying on it.

---

## 1. GitHub portfolio export (F1–F4)

Files: `frontend/src/site/lib/portfolioExport.ts` (REST calls, scopes), `frontend/src/site/lib/githubToken.ts` (connect, token cleanup, one export run), `frontend/src/site/pages/PortfolioExportPage.tsx` (UI).

### 1.1 How it works [review]

1. Before connecting, the learner picks **Private repository too** (the default) or **Public repositories only**.
2. `connectGithub` calls Supabase `auth.linkIdentity({ provider: "github", options: { scopes } })`. The scope is `repo` for private and `public_repo` for public (`githubScope`).
3. After the GitHub redirect, Supabase returns the GitHub token once, as `session.provider_token`. supabase-js keeps it inside the saved session in `localStorage` (`sb-<project>-auth-token`).
4. **Create repository** runs `runGithubExport`, in this order:
   1. Confirm.
   2. `POST /user/repos` with `private: true` unless public was chosen.
   3. `GET /repos/{full}/git/ref/heads/{branch}`, `POST /repos/{full}/git/trees`, `POST /repos/{full}/git/commits`, `PATCH /repos/{full}/git/refs/heads/{branch}`.
   4. Drop the token.
5. `forgetGithubToken` drops the token with `auth.refreshSession()`. The refresh-token grant returns no provider token, and supabase-js replaces the saved session. The learner stays signed in.
6. **Connect again**: Supabase refuses to link a GitHub identity that is already linked. The page therefore asks first (`RELINK_NOTICE`), then unlinks the old GitHub identity and links again. It records `sqlp.gh.relink` in `sessionStorage`, so the page can explain a GitHub step that was cancelled or failed. An account whose only identity is GitHub is never unlinked.

### 1.2 Permission matrix

GitHub OAuth app scopes. Sources: GitHub Docs, "Scopes for OAuth apps", and the REST docs for "Create a repository for the authenticated user". These were not re-checked on 2026-12-25.

| Action | Scope needed | Notes |
|---|---|---|
| Create a **public** repository under the user and push to it | `public_repo` | `public_repo` gives read/write access to code (and statuses, collaborators, deployments) in **public** repositories only. It gives no access to private repositories. |
| Create a **private** repository under the user and push to it | `repo` | OAuth has no narrower scope. `repo` gives full control of **all** private repositories the user can reach: code, settings, collaborators, webhooks and deploy keys. The page says this in plain words before connecting. |
| Create a repository in an **organization** (`POST /orgs/{org}/repos`) | `public_repo` or `repo`, as above, **plus** the user's permission to create repositories in that org | **Not implemented**: DataForge creates repositories under the user only. [uncertain] An org can restrict OAuth app access ("third-party application access policy"). If it does, an owner must approve the app before any org repository can be used. |
| Read basic profile / metadata | no scope for public data | [uncertain] Supabase GoTrue's GitHub provider adds `user:email` to the requested scopes by default, so it can read the account's email. Confirm in the Supabase dashboard or the GitHub consent screen. |
| Scopes granted earlier | — | [uncertain] If the learner granted `repo` to this OAuth app earlier, it is not confirmed that a later request for `public_repo` gets a narrower token. The real scopes are in GitHub's `X-OAuth-Scopes` response header. A 403 message includes `X-Accepted-OAuth-Scopes` when GitHub sends it. |

Private stays the default. It was not switched.

### 1.3 Token lifecycle

| Stage | Where the token is | Verified |
|---|---|---|
| After the GitHub redirect | `session.provider_token` in the saved Supabase session (`localStorage`). DataForge never writes it anywhere else. | [test] `sitePortfolioToken.test.ts` uses the real supabase-js client |
| Sent | Only in the `Authorization: Bearer` header to `https://api.github.com`, and only after the learner confirms | [test] |
| After a successful export | Dropped (`refreshSession`). The session stays signed in. | [test] |
| After a failed export | **New:** also dropped, for 401, 403, 404, 5xx, network errors, and a private repository that GitHub created as public. Two exceptions keep it: a repository name that is already taken (422, nothing created), and a name that DataForge itself rejects. The learner can then rename without another GitHub round trip. | [test] `sitePortfolioGithub.test.ts` "token cleanup after every failure kind" |
| Disconnect GitHub | Dropped | [test] |
| Refresh fails (for example offline) | Stays until the next refresh or sign-out. The page says so and advises signing out on a shared computer. | [review] |
| On GitHub's side | [uncertain] OAuth app tokens have no fixed expiry. GitHub revokes them when the user revokes the app, and GitHub Docs say it revokes tokens that are unused for a year. Dropping the token in the browser does **not** revoke it at GitHub: DataForge holds no client secret and cannot call the revoke API from the browser. | — |

A token is never logged or shown [test]:

- The export code has no `console.*` calls (grep).
- Error text never includes the token. `redactGithubToken` also removes any `gho_`/`ghp_`/`ghu_`/`ghs_`/`ghr_`/`github_pat_` string, and the token itself, from any message GitHub returns.
- The test suite spies on every `console` method in every test, and asserts that the token never appears there, in results, or in storage after cleanup.
- The `sqlp.gh.pending` record (see below) holds no token.

### 1.4 Error handling (new in this round) [test]

Later the same day the residual review (`DEPENDENCY_SECURITY.md`, Phase 6) added four things:
- The token is scrubbed on reload or close (`pagehide`) and dropped when the learner leaves the page.
- One export runs at a time (lock).
- A public repository created against a private choice now gets an explicit warning, and no retry is offered for it.
- `sqlp.gh.pending` is bound to the signed-in account.

The PostgreSQL tests now run behind `backend/tests/pg_guard.py`.

| Case | Behaviour |
|---|---|
| 401 (expired or revoked token) | Message "GitHub access has expired or was revoked. Connect GitHub again." The token is dropped. A revoke **after** the repository was created remembers the repository (below). |
| 403, or 404 on create (missing scope) | Explains the missing permission and shows the needed scope if GitHub sends it. The token is dropped. |
| 403 with `x-ratelimit-remaining: 0` | Reported as a rate limit, not as a permission problem. |
| 422 on create (name taken) | Nothing is created and no further calls are made. The token is kept so the learner can rename. GitHub refuses the duplicate itself, so no second repository is created. |
| Push fails after the repository was created | `sqlp.gh.pending` in `sessionStorage` keeps `{fullName, name, url, branch, private}` (no token). The next **Create** with the same name, after connecting again, checks the repository (`GET /repos/{full}`), never POSTs `/user/repos` again, and finishes the commit. If the repository was deleted meanwhile (404), it is created again, once. |
| Resume, but visibility differs from the choice | Stops. Nothing is pushed. |
| Private chosen, but GitHub reports the new repository as public | Stops before any learner file is pushed. Only GitHub's `auto_init` README exists. The message tells the learner to check the repository. |
| Network error | "Could not reach GitHub." |
| GitHub consent denied or cancelled (`?error=access_denied`, query or hash) | "GitHub access was not granted, so nothing was exported." If the old link had been removed first, the page also shows the "disconnected" notice. |
| Learner content and session | The selection and files are only read. The selection is also saved in `sessionStorage` across the GitHub redirect. The progress keys and the Supabase session are untouched. |
| Accidental public repository | The page starts private (the access radio and the checkbox both default to private). The create body is asserted `private: true` unless public was chosen. The confirmation says PRIVATE or PUBLIC in capitals. |

Tests in `frontend/src/test/sitePortfolioGithub.test.ts` (16), one per listed case: private export, public export, no accidental public, token expired, token revoked, insufficient permission, rate limit, duplicate name, push failure plus resume, existing repository, network, cancellation, auth denied, reconnect confirmation, no token in errors/logs, token cleanup for each failure kind.

### 1.5 GitHub App / fine-grained tokens (option, not implemented)

A GitHub App could replace the broad `repo` scope with per-repository permissions [uncertain on the exact names; check GitHub Docs]:

- *Administration: write*, to create repositories.
- *Contents: write*, to push.
- *Metadata: read*, which every GitHub App has.

User-to-server tokens can be set to expire after about 8 hours, with refresh tokens.

Operational needs:

- Register and own a GitHub App.
- Keep its client secret and private key on a server (for example a Supabase Edge Function), not in the browser.
- Do the token exchange and refresh server-side.
- Decide how the app is installed, because access to new repositories depends on the installation's repository selection.
- [uncertain] Supabase's `linkIdentity` GitHub provider is an OAuth app flow and does not issue GitHub App installation tokens.

Fine-grained personal access tokens would need learners to create and paste a token: worse UX, and the token is handled in the page.

---

## 2. Backend verification (I1–I6)

Python 3.13.9. Packages: the existing read-only venv `sql-practice-platform-sec-backend/.venv-backend`. Its pins match `backend/requirements.txt` (`pip check`: no broken requirements).

### 2.1 Test suite [runtime]

| Run | Result |
|---|---|
| Base `2e52b5b`, before any change, no PostgreSQL | 192 passed, 5 skipped (the PostgreSQL tests) |
| After changes, no PostgreSQL | 205 passed, 8 skipped |
| After changes, PostgreSQL 16, admin = superuser `postgres` | **213 passed, 0 skipped** |
| After changes, PostgreSQL 16, admin = `sql_provisioner` (non-superuser, as `database/roles.sh` creates it) | **213 passed, 0 skipped** |
| `tests/test_project_roles_pg.py` alone, before adding tests (both admin modes) | 5 passed / 5 passed |

PostgreSQL setup:

- Server: PostgreSQL 16.15 (Homebrew), `initdb` in a scratch directory, `scram-sha-256` auth, `listen_addresses=127.0.0.1`, port 55441.
- Databases `northwind` and `sql_practice` were created, then `database/roles.sh` was run.
- `DATAFORGE_TEST_PG_READONLY_PASSWORD` and `DATAFORGE_TEST_PG_APP_PASSWORD` were set, so no test skipped.
- The cluster was stopped afterwards.

Incident to note: the first uvicorn start (§2.4) used the default settings. Its startup tried `localhost:5432` as `sql_app` and failed with `role "sql_app" does not exist`. No query ran and nothing changed. All later runs set every database URL to port 55441.

### 2.2 Loader role on PostgreSQL 16 [runtime]

New tests in `backend/tests/test_project_roles_pg.py`:

- `test_loader_cannot_escalate_from_a_dump`: 19 escalation attempts, each in its own uploaded `.sql` file. Each one must fail with "permission denied" or "must be owner", and the project still loads:
  - `CREATE EXTENSION` dblink, file_fdw, postgres_fdw, plperlu: "Must be superuser to create this extension".
  - `COPY ... FROM PROGRAM`.
  - `COPY` from or to a server file (pg_read/pg_write_server_files).
  - `pg_read_file`, `pg_ls_dir`, `lo_import`.
  - `SET ROLE` to the admin, `postgres` or `sql_readonly`, and `SET SESSION AUTHORIZATION`.
  - `ALTER ROLE CURRENT_USER SUPERUSER`, `CREATE ROLE`.
  - Replacing `pg_catalog.now()`, renaming `pg_catalog.pg_sleep`.
  - `ALTER SYSTEM`.

  Afterwards the test also asserts:
  - No untrusted extension is installed and no extra table exists.
  - The role is not a superuser, is `NOINHERIT`, and is a member of no role.
  - No file was written.
- `test_trusted_extension_is_allowed_by_design`: as a database owner, the loader **can** create trusted extensions such as `pgcrypto` (PostgreSQL 13+ behaviour). These run no programs and read no files. This is accepted and documented, not a defect.
- `test_project_roles_cannot_reach_each_other`: two projects. Neither loader role can CONNECT to the other's database, neither is a member of the other, and a locked loader cannot log in. This holds without `roles.sh`.

Already covered by existing tests and still passing:

- COPY PROGRAM refused, and the role has no pg_execute_server_program or pg_read_server_files membership.
- The role is locked (NOLOGIN) after loading.
- With `roles.sh`: no CONNECT to `sql_practice`, `northwind` or `postgres`.
- The `U&"pg\005fsleep"` bypass is refused by the validator.
- Unparseable SQL gets PostgreSQL's own error.

"Alter app functions": the app's functions live in `sql_practice`, which the loader cannot connect to (asserted). Inside its own database it cannot change `pg_catalog`.

[review] Not tested: as owner, the loader can `ALTER DATABASE <own> SET ...` for user-settable parameters (for example `search_path`), and can create functions in its own `public` schema. Those settings apply to `sql_readonly` sessions on that project database only. Role-level settings (`default_transaction_read_only`, `statement_timeout`) take precedence over database-level ones. Impact is limited to the uploader's own project database. Low.

### 2.3 Uploads (`POST /api/projects`) [test, with a real app and a faked app-DB session]

New file `backend/tests/test_upload_hardening.py`. Gaps were checked against `test_security.py` first.

| Property | Result |
|---|---|
| Duplicate file names in one request | **Defect found and fixed**. The second file silently overwrote the first in the staging directory and was then loaded twice under two table names. Now 400 "Two files are named …" (case-insensitive). Fix in `backend/app/api/project_routes.py`. |
| Invalid encoding (CSV) | 400 "Could not read the upload: 'utf-8' codec can't decode …". An invalid-UTF-8 `.sql` dump is read inside the per-dump `try` and becomes a warning [review]. |
| Oversized CSV field (300 KB) | 400 "field larger than field limit (131072)" (Python csv engine). |
| MIME/extension mismatch | The extension picks the parser and the declared MIME type is ignored. A `.csv` holding a ZIP gives 400. A `.xlsx` holding text gives 400 "not a valid .xlsx file". A disallowed extension gives 400. |
| Nested archive, absolute or `../` entry names, symlink entries, duplicate entries inside an `.xlsx` | Never extracted: parts are read in memory (`zipfile.open` / openpyxl). No file appears outside the staging directory. No 500. The backend has no `extractall` or `extract` call (grep). |
| Path in the uploaded file name | Reduced to the base name. |
| Temp cleanup after failure | Every staging directory (`sqlp-upload-*`) is removed after a parse error, a bad workbook, a duplicate name, and a provisioning failure. |
| [review] Project folder after a provisioning failure | `create_from_upload` creates `projects/<slug>/` (schema.sql, er_diagram.mmd, no data) before `_create_database`, outside the rollback `try`, so a failure leaves that folder. Not a security issue. Not fixed. |

### 2.4 Network

| Property | Result |
|---|---|
| uvicorn default bind | [runtime] `python -m uvicorn app.main:app --port 58123` listened on **IPv4 127.0.0.1 only** (lsof). `127.0.0.1` and `localhost` gave 200. `[::1]` gave connection refused (curl exit 7). The machine's LAN address gave connection refused. [test] `uvicorn.Config().host == "127.0.0.1"`, and the README command uses `--host 127.0.0.1`. |
| IPv6 | [runtime] Nothing listens on `::1`. Browsers that try `::1` for `localhost` fall back to 127.0.0.1. [test] A `Host: [::1]:8000` header is refused (400) by the default `ALLOWED_HOSTS=localhost,127.0.0.1`. |
| docker-compose | [test, existing] Every published port is `127.0.0.1:` (`test_compose_ports_loopback_only`). Inside the container uvicorn binds `0.0.0.0`, which is reachable only through the loopback-published port. |
| CORS preflight | [test] An allowed origin gets 200 and `Access-Control-Allow-Origin` with that origin. `http://evil.example` gets 400 and no ACAO header. |
| Host check | [test] An unlisted Host gets 400 (existing DNS-rebinding test, plus the new IPv6-literal case). |

---

## 3. Dependency audits [runtime]

**Superseded on 2026-12-25 at 15:02Z** by `DEPENDENCY_SECURITY.md`. After the G1 compatible fixes, the full audit is 12 (3 critical, 4 high, 3 moderate, 2 low; was 23). The production audit is unchanged at 2 low. The table below is the earlier record.

| Tool | Version | Date (UTC) | Scope | Result |
|---|---|---|---|---|
| pip-audit (scratch venv, PyPI/OSV default) | 2.10.1 | 2026-12-25T13:40Z | `backend/requirements.txt` (all pins, test tools included) | **No known vulnerabilities found** |
| npm audit | npm 11.20.0, node v26.12.0 | 2026-12-25T13:48Z | `frontend`, `--omit=dev` (250 prod packages) | **2 low**: `katex` 0.16.47 (GHSA-238p-pmpm-9mq7, prototype pollution can bypass trust restrictions) through `mermaid` 11.17.2 |
| npm audit | same | 2026-12-25T13:48Z | `frontend`, all (699 packages) | 23: 4 critical, 5 high, 12 moderate, 2 low. All except the katex/mermaid pair are dev-only. |

Dev-only findings:

- critical:
  - `vitest` 2.1.9: GHSA-5xrq-8626-4rwp (UI server), GHSA-82fw-gwwq-j7x9.
  - `vite`: the direct 6.4.5, plus 5.4.21 under `vitest` and `vite-node`; npm's range is `<=6.4.5`. GHSA-4w7w-66w2-5vf9 and launch-editor advisories, all dev-server or Windows-only. Vite builds the static site but does not ship in it.
  - `tinypool`: GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr.
  - `cross-spawn`: Windows-only command injection.
- high:
  - `@playwright/test` 1.49.1 / `playwright`: GHSA-7mvr-c777-76hp, browser download without certificate check.
  - `jsdom` 25 / `parse5`: DoS.
  - `ws`: DoS.
- moderate: `esbuild` dev-server CORS (GHSA-67mh-4wv8-2f99), `minimatch`, `semver`, `postcss-selector-parser`, the typescript-eslint chain.

Exceptions (no upgrade in this round, per "no major upgrades"):

- **katex/mermaid (prod, low)**: the fix needs `mermaid@13` (major). Accepted until a planned mermaid upgrade. Mermaid renders only DataForge's own diagrams.
- **vitest/vite/tinypool/esbuild/jsdom (dev)**: npm's suggested fixes are `vitest@5` and `jsdom@31` (majors). A vite 6.x patch above 6.4.5 was not checked. These run only on developer machines and in CI, never in the deployed static site. The Vite dev server binds loopback (`test_vite_dev_server_not_on_all_interfaces`).
- **Non-major fixes available**: `@playwright/test` 1.66.1, `ws`, `cross-spawn`, `minimatch`, `semver`, `postcss-selector-parser`, typescript-eslint. These are a `package.json`/lockfile change outside this agent's files. Owner action: run `npm audit fix` (without `--force`) in a separate change, then the full test suite.

---

## 4. Frontend checks for this change [runtime]

- `npx vitest run` on `sitePortfolioGithub`, `sitePortfolioExport`, `sitePortfolioToken` and `siteGithubScope`: **4 files, 34 tests passed** (16 new).
- `npx eslint src`: 0 problems.
- `npx tsc -b`: 1 error, `src/test/siteClauseDiffCertainty.test.ts(9,10) TS6133 'HIDDEN_ROWS'`. That file belongs to another agent in this worktree. The export files type-check.

## 5. Changed files

- `frontend/src/site/lib/portfolioExport.ts`: `GithubError` kinds, `redactGithubToken`, resume into an existing repository, public-result guard, plainer `repo` explanation.
- `frontend/src/site/lib/githubToken.ts`: `runGithubExport` (confirm, push, cleanup on success and failure), `sqlp.gh.pending`, `oauthErrorFromUrl`.
- `frontend/src/site/pages/PortfolioExportPage.tsx`: uses `runGithubExport`, shows denied-consent errors, keeps the selection across the redirect, catches connect errors, updated token copy.
- `frontend/src/test/sitePortfolioGithub.test.ts` (new). `sitePortfolioExport.test.ts` and `sitePortfolioToken.test.ts` were adjusted for the new copy and the `private` field.
- `backend/app/api/project_routes.py`: refuses duplicate file names.
- `backend/tests/test_project_roles_pg.py`: 3 new PostgreSQL tests.
- `backend/tests/test_upload_hardening.py` (new): 13 tests.
- `docs/production/SECURITY_VERIFICATION.md` (this file).
