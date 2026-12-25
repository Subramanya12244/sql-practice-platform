# Release readiness (2026-12-25)

Written as the proposed path from this worktree to production. The owner then approved the deployment ("deploy it", 2026-12-25); see "Release decision" at the end for what that release contains.

## State at the end of the round

- Worktree `sql-practice-platform-auditfix`, branch `integrate/sec-reg`, HEAD `2e52b5b`, all changes uncommitted.
- `origin/main` is `7095177` (Editor + Debug Studio, deployed by another session). This round is two commits behind it.
- The worktree mixes two change sets:
  1. **This round** (production closure): the files listed in the final report.
  2. **Another session's asset-cache recovery work** (not reviewed here): `public/sw.js`, `src/site/entry-client.tsx`, `src/site/lib/chunkRecovery.ts`, `scripts/serve-dist.mjs`, `docs/reliability/`, `e2e/asset-proxy.ts`, `e2e/regression-p0-assets.spec.ts`, `src/test/siteServeDistHeaders.test.ts`, `src/test/siteServiceWorkerAssets.test.ts`, `src/test/siteChunkRecovery.test.ts`, and in `public/_headers` the removal of the `/assets/*` immutable Cache-Control rule.

## Recommendation per component

| Component | Recommendation | Condition |
|---|---|---|
| Supabase migrations 013–015 | Nothing to deploy | Verified installed in production (read-only catalog check) |
| Sync fixes (`progressSync.ts`, `account.ts`) | Release | After rebase and gates |
| GitHub export hardening (private default kept) | Release | After rebase and gates |
| Resumable placement | Release | After rebase and gates; the three product questions in `KNOWN_LIMITATIONS.md` L10 can follow later |
| Daily "Resources" phone overflow fix | Release | After rebase and gates |
| Clause diagnosis wording (F1), PDF error surfacing, Python file fixes, rounding diagnosis, ZIP/save errors, Clear button | Release | After rebase and gates |
| `/*.data` Content-Type rule in `_headers` | Release | Verify the header and any compression on the live site after deploy |
| CI workflow fixes (60 min CI limit, deploy not cancelled mid-way, live-check readiness, nightly backend on PostgreSQL 16, job summaries, trace without screenshots) | Release | Watch the first CI, deploy and nightly runs; they have never run on GitHub |
| Compatible dev dependency upgrades (vite 6.4.6, typescript-eslint 8.77.0, cross-spawn, ws, postcss-selector-parser, semver) | Release | Production packages are unchanged |
| Backend fixes and tests (not deployed) | Merge | Backend is not deployed |
| Asset-cache recovery work (other session) | **Hold for its own review** | Not reviewed in this round; it changes caching (`_headers`) and the service worker |
| `@playwright/test` 1.66 | **Owner decision** | Changes browser revisions in CI and locally |
| vitest 4, jsdom 28/29, Mermaid 12 or a KaTeX override | **Separate work** | Major upgrades |

## Proposed release steps (each needs the owner's go-ahead)

1. Decide what happens to the asset-cache recovery work. In `public/_headers`, keep only this round's `/*.data` block if that work is held back.
2. Create a branch from `origin/main` (`7095177`) and bring this round's files onto it. `PythonWorkspace.tsx` and `localData.ts` changed on both sides; a trial three-way merge of both was clean.
3. On that branch, run:
   - `npx tsc -b`, `npm run lint`;
   - `npx vitest run` with `TZ=UTC` (as CI) and the `.venv-daily` Python on PATH;
   - the backend suite without PostgreSQL and with a disposable PostgreSQL 16 (`DATAFORGE_TEST_PG_DISPOSABLE=yes`);
   - `npm run build:site`, `check:prerender`, `check:bundle`;
   - the pre-deploy browser gate (P0 grading/flow/runtime on desktop and mobile, axe on desktop, the two Daily exercises);
   - P1/P2, `ux-redesign`, `responsive-overflow`, `placement` on desktop and mobile;
   - the Firefox and WebKit subset.
4. Push the branch and let the CI workflow run (now with a 60 minute limit).
5. Merge to `main`. The deploy workflow runs its own gates before `wrangler deploy` and the live check after it.
6. After the deploy: check the `/*.data` Content-Type and compression on the live site, and run the live check from CI rather than from this machine (`KNOWN_LIMITATIONS.md` L8).

## Owner decisions

1. Release this round as described above, or a subset.
2. The asset-cache recovery work: review and release separately, or drop.
3. `@playwright/test` 1.49 to 1.66 (G2).
4. Major upgrades: vitest 4, jsdom 28/29; Mermaid 12 or a KaTeX override (production finding exception review date 2027-03-31).
5. Placement: restore typed SQL after a reload? Two-tab behaviour? Should Reset progress drop a check in progress?
6. Supabase advisor items: leaked password protection; `SECURITY DEFINER` grants to `anon`/`authenticated`; mutable `search_path` functions; extension in `public`. Any change is a production change and needs its own approval.
7. GitHub export: stay with OAuth scopes (`repo` for private) or set up a GitHub App.
8. Make the "Checks" workflow a required status check on `main` (branch protection is off).
9. Fix the Python editor height on phones (`KNOWN_LIMITATIONS.md` L25) after the rebase onto the Debug Studio editor code.

## Release decision (2026-12-25)

The owner approved the deployment. The release follows the steps above with these choices:

- **Included:** this round's files only, as one commit on top of `origin/main` `7095177`, made without touching the worktree (a temporary index, then a three-way tree merge with merge base `2e52b5b`; no conflicts). In `public/_headers` only the `/*.data` Content-Type block is included; `main`'s `/assets/*` immutable Cache-Control rule stays as it is.
- **Not included:** the other session's asset-cache recovery work (still uncommitted in the worktree, untouched); `@playwright/test` 1.66; the major upgrades.
- **Checked before the push**, on an export of the exact release tree: type check, lint, Python block check, content registry, production build, prerender check, bundle budget and content guards, then unit tests and the P0 browser gate. The deploy workflow runs its own gates again before `wrangler deploy`, then the live check.
