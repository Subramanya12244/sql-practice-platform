# Production closure: baseline (2026-12-25)

Recorded before any change in this round. Every line below was observed with a command; nothing is copied from a report without a check.

## Repository and deployment identity

| Question | Answer | Evidence |
|---|---|---|
| Worktree and branch | `sql-practice-platform-auditfix`, branch `integrate/sec-reg` | `git status --branch` |
| HEAD | `2e52b5b` ("CI proposal: browser gate before deploy, content guards, Python 3.13, nightly full suite") | `git log --oneline -1` |
| `origin/main` | `2e52b5b` (same commit) | `git fetch && git rev-parse origin/main` |
| Does `2e52b5b` exist locally and is it an ancestor of HEAD? | Yes; it is HEAD | `git merge-base --is-ancestor` |
| Local changes beyond it | None: no modified, staged or untracked files at the start | `git diff --stat`, `git diff --cached --stat` |
| Deployment run for this commit | GitHub Actions run 51764255579, event `push`, 09:37:49Z to 10:08:38Z, conclusion success; jobs `deploy` (includes content guards, browser gate 326 s, Cloudflare deploy) and `Live check` both success | `gh run view 51764255579` |
| Cloudflare Worker | `dataforge` (static assets), `frontend/wrangler.jsonc` | file |
| Production URL | https://dataforge.dataforge-learn.workers.dev | `deploy.yml` live-check env |
| Nightly workflow runs | None yet: `e2e-nightly.yml` was added in `2e52b5b` today; its first scheduled time is 20:30 UTC | `gh run list --workflow=e2e-nightly.yml` returned `[]` |
| Supabase migrations in the repo | 15 files, `001_accounts.sql` to `015_progress_reset_guard.sql` | `ls supabase/migrations` |

## Other work in progress that can overlap

- Another session works in the worktree `sql-practice-platform-ed-integrate` (branch `feature/editor-integrate`, Debug Studio), based on `e8654c9` with 84 changed files at the time of this baseline. Its memory notes say it will rebase onto `origin/main` and push after its own gates. It touches `PracticePanel.tsx`, `PythonWorkspace.tsx` and `localData.ts`, which this round may also touch. This round does not commit or push, so any later integration has to reconcile both.
- `_phase4*-archive/` and `*-backup-*` folders are frozen and are not touched.

## External access in this round

| Need | Status |
|---|---|
| Production Supabase (migration 014/015 check, real sync) | The Supabase MCP plugin and the claude.ai Supabase connector both need interactive sign-in; this session cannot complete OAuth, and no tools were exposed (`ToolSearch` found none). Status: **AWAITING AUTHORIZED PRODUCTION READ-ONLY CHECK**. |
| Production site | Public read-only HTTP requests and browser runs against public pages only (no accounts, no learner data). |
| GitHub | `gh` CLI read-only queries (runs, branch protection). No pushes in this round. |
| Browsers | System Chrome (`E2E_CHANNEL=chrome`); Playwright Firefox 1466 and WebKit 2104 are installed; bundled Chromium is not. Actual Safari is not available. |

## What can be done offline

Code audits, unit and mock-integration tests, throwaway PostgreSQL 16 clusters for migrations and backend role tests, local production builds served by `scripts/serve-dist.mjs`, Chromium/Firefox/WebKit browser runs against local builds.

## What needs external access or authorization

Production Supabase read-only checks (V-PROD-4) and real synchronization; any commit, push, merge or deploy; GitHub OAuth app configuration (scope or GitHub App changes); physical Safari and mobile devices.
