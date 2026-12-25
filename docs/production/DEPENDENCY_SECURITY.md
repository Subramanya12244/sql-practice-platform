# Dependency security remediation (agent B2)

Status (2026-12-25, 15:00Z): **G1 is applied.** G1 is the set of compatible fixes: vite 6.4.6, cross-spawn, ws, typescript-eslint, postcss-selector-parser and semver. It was applied after the owner's "deps unlocked", one group at a time, with a check after each group.
- G2 (Playwright 1.66) is **not approved** this round.
- The vitest 4 and jsdom majors, mermaid 12 and the katex override are proposals only.
- npm audit, all dependencies: **23 → 12**. Production audit: **2 low, unchanged**.
- No production (browser-shipped) package changed.
- Nothing is committed, pushed or deployed.

File fingerprints:
- Baseline: `package.json` md5 `e2c5f02d…`, `package-lock.json` md5 `93daff09…`.
- Final: `package.json` md5 `535d86d6…`, `package-lock.json` md5 `a2453540…`.

## Phase 1 — Baseline [runtime, 2026-12-25T14:03Z]

| Item | Value |
|---|---|
| Worktree / branch / HEAD | `sql-practice-platform-auditfix` / `integrate/sec-reg` / `2e52b5b` (deployed) |
| Uncommitted work | 35 modified and 25 untracked paths at 14:40Z (agents A–E and B2, `git status --short`). All of it is preserved. |
| Node / npm | v26.12.0 / 11.20.0. CI uses Node 22 (`actions/setup-node`, `node-version: 22`). |
| Package manager / lockfile | npm, `frontend/package-lock.json` lockfileVersion 3. Existing overrides: `dompurify 3.5.2`, `es-toolkit 1.54.0`. |
| `npm audit --json` | exit 1. 23 entries: 4 critical, 5 high, 12 moderate, 2 low. 699 packages (prod 250, dev 437). |
| `npm audit --omit=dev --json` | exit 1. 2 low (`mermaid`, `katex`). |
| `npm audit fix --dry-run --json` | exit 1. Would add 1, remove 1 and change 19 packages, all semver-compatible (listed in group G1 below). It fixes none of the vitest/jsdom/mermaid/playwright entries. |

Raw JSON: `/private/tmp/claude-501/s/957524814606/scratchpad/deps/{audit-all,audit-prod,fix-dry}.json`.

### Root causes

The 23 entries come from **10 independent root causes**:

| # | Root cause | Audit entries it produces |
|---|---|---|
| R1 | `vitest` 2.1.9 (direct dev) | vitest, @vitest/mocker, vite-node, tinypool, esbuild (0.21.5 copies), vite (5.4.21 copies) |
| R2 | `vite` 6.4.5 (direct dev, top level) | vite (GHSA-p4f5 only) |
| R3 | `jsdom` 25.0.1 (direct dev) | jsdom, parse5 |
| R4 | `ws` 8.21.3 (dependency of jsdom, in-range fix) | ws |
| R5 | `@playwright/test` pinned `1.49` | @playwright/test, playwright |
| R6 | `cross-spawn` 7.0.6 (dependency of eslint) | cross-spawn |
| R7 | `typescript-eslint` 8.72.2, which brings `minimatch` 10.2.6 | typescript-eslint and 5 `@typescript-eslint/*` entries, minimatch |
| R8 | `postcss-selector-parser` 6.1.5 (dependency of tailwindcss) | postcss-selector-parser |
| R9 | `semver` 6.3.1 (dependency of @babel/core, through @vitejs/plugin-react) | semver |
| R10 | `katex` 0.16.47, pinned by `mermaid` 11.17.2 (`katex ^0.16.47`), **production** | mermaid, katex |

### Inventory

Advisory pages are `https://github.com/advisories/<GHSA>`.

| Package | Advisory | Severity | Installed | Fixed | Dependency path | Where it runs | Proposed action |
|---|---|---|---|---|---|---|---|
| vite | GHSA-p4f5-76q4-ffq7 (dev server RCE when exposed with `--host`/`server.host`) | critical | 6.4.5; 5.4.21 ×2 | 6.4.6 (no 5.x fix) | root → vite; root → vitest → vite; vitest → vite-node → vite | local dev server, Docker dev (`VITE_DEV_HOST=0.0.0.0` inside the container), Playwright webServer locally. Not CI, not prod. | G1: vite 6.4.6. The 5.4.21 copies go with R1. |
| vite | GHSA-587h-7wmj-h5pm (launch-editor, Windows) | high | 5.4.21 | 6.4.4 | via vitest | Windows only | R1 |
| vite | GHSA-4w7w, v6wh, 698v, r825, fx2h, rq7h (moderate); 9jrq (low) | mod/low | 5.4.21 | ≤6.4.4 | via vitest | dev server | R1 |
| vitest | GHSA-5xrq-8626-4rwp (UI server file read) | critical | 2.1.9 | 3.2.6 / 4.1.0 | root → vitest | tests. UI/API server is not used. | G3 (major) |
| vitest, @vitest/mocker | GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8 | moderate | 2.1.9 | 4.1.11 / 4.1.12 | root → vitest → @vitest/mocker | tests | G3 |
| tinypool | GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr (prototype-pollution gadget leading to RCE) | critical | 1.1.1 | 2.1.2 | root → vitest → tinypool | tests, CI | G3 (vitest 4 drops tinypool) |
| vite-node | through vite | moderate | 2.1.9 | — | root → vitest → vite-node | tests, `content:registry`/`klib:index` scripts, CI | R1 |
| esbuild | GHSA-67mh-4wv8-2f99 | moderate | 0.21.5 ×2 | 0.25+ | vitest → vite@5 → esbuild | vitest's internal vite | R1 |
| jsdom → parse5 | GHSA-wp8c-jm64-5g84 (DoS on two low surrogates) | high | parse5 7.3.0 | parse5 8.1.1 (jsdom ≥28 allows `^8`) | root → jsdom → parse5 | tests (jsdom environment) | G3: jsdom 28.x or 29.x (major) |
| ws | GHSA-37g9-w4hg-h9qr (pong flood OOM) | high | 8.21.3 | 8.23.0 | root → jsdom → ws | tests | G1: in range → 8.23.4 |
| @playwright/test → playwright | GHSA-7mvr-c777-76hp (`curl -k` in branded-Chrome install scripts) | high | 1.49.1 | 1.55.1 | root → @playwright/test → playwright | e2e locally and in CI | G2: 1.66.1 (package.json pin change) |
| cross-spawn | GHSA-ghv9-86vm-4v8m (critical), GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f (high); Windows batch-file injection | critical | 7.0.6 | 7.1.1 | root → eslint → cross-spawn | lint (dev, CI) | G1: 7.1.2 |
| typescript-eslint + 5 sub-packages, minimatch | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | moderate | 8.72.2 / minimatch 10.2.6 | 8.77.0 / minimatch 11.0.23 | root → typescript-eslint → @typescript-eslint/typescript-estree → minimatch | lint | G1 |
| postcss-selector-parser | GHSA-67xj-gfww-g738 (quadratic parse) | moderate | 6.1.5 | 6.1.6 | root → tailwindcss (and postcss-nested) → postcss-selector-parser | build (Tailwind) | G1 |
| semver | GHSA-rfgr-cjwv-66j6 (ReDoS) | moderate | 6.3.1 | 6.3.2 | root → @vitejs/plugin-react → @babel/core → semver | build/dev | G1 |
| katex (via mermaid) | GHSA-238p-pmpm-9mq7 (read-side prototype-pollution gadget, `trust`) | low | 0.16.47 | 0.18.2 | root → mermaid → katex | **production browser** (lazy chunk) | Phase 4: defer, or override (see below) |

## Phase 2 — Exploitability of the critical and high findings [review of each advisory text via `gh api /advisories/<id>`]

Severity is kept as published. "Dev only" is recorded as context, not used to downgrade.

| Advisory | Direct? | Where it runs | Attacker input and preconditions | Mitigation in place | Smallest safe fix |
|---|---|---|---|---|---|
| GHSA-p4f5 vite RCE | top-level vite is direct | local `npm run dev`/`dev:site`; Docker dev; Playwright webServer when `E2E_BASE_URL` is unset. Not install, not CI (CI serves the built files with `serve-dist.mjs`), not the prod browser. | A crafted HTTP request to a dev server **exposed to the network**. | `vite.config.ts` uses `localhost` unless `VITE_DEV_HOST` is set. `vite.site.config.ts` uses the default (localhost). Compose publishes only on `127.0.0.1`, **but inside Docker the server binds 0.0.0.0, so other containers on the same network can reach it.** | Patch 6.4.6, in range. |
| GHSA-5xrq vitest | direct | test runs | The Vitest UI/API server exposed to the network, or UI/Browser Mode on Windows. | No `--ui`/`api.host` anywhere in the scripts or CI. macOS/Linux only. | vitest ≥3.2.6. That is a major; 4.1.12 also fixes the mocker advisories and removes tinypool. |
| GHSA-5gmw / GHSA-85c8 tinypool | transitive (vitest) | every vitest run, CI | `Object.prototype` must already be polluted inside the test process (by another vulnerable package or test code). Then the worker loads attacker code. | Test inputs are first-party. No known pollution source. | Only tinypool ≥2.1.2, which vitest 2/3 does not allow (`^1.1.1`). Fixed by vitest 4. An override to tinypool 2 under vitest 2 is **not** proposed: a major API change inside the test runner. |
| GHSA-ghv9 / m6qr / w3gc cross-spawn | transitive (eslint) | lint | Windows only: crafted arguments to a batch file run by cross-spawn. | macOS dev, Ubuntu CI. | 7.1.2, in range. |
| GHSA-wp8c parse5 | transitive (jsdom) | tests | Crafted HTML with two low surrogates crashes the parser (DoS). | Test fixtures are first-party. | jsdom ≥28 (major, permits parse5 `^8`). An override of parse5 8 under jsdom 25 is not proposed (major API). |
| GHSA-7mvr playwright | transitive of the direct @playwright/test | e2e locally and in CI | A MitM while Playwright's **branded Chrome** reinstall scripts run (`curl -k`). | CI runs `npx playwright install --with-deps chromium`, which does not use those scripts. | 1.55.1+. Proposed 1.66.1 (same major, package.json pin change), with browser re-install. Coordinate with agent A (playwright config and CI). |
| GHSA-37g9 ws | transitive (jsdom) | tests | A malicious WebSocket peer floods pings (OOM). | Tests open no external WebSocket. | 8.23.4, in range. |
| GHSA-587h vite@5 launch-editor | transitive (vitest's vite) | dev | Windows only. | — | vitest major (R1). |

## Phase 3 — Proposed plan (NOT applied: waiting for "deps unlocked")

Order: critical with a compatible fix, then high, then the other non-major fixes, then moderate/low.
- Every step is one explicit command.
- After each step: compare the lockfile diff against the dry-run, then run `tsc -b`, lint, and the targeted tests.
- No `npm audit fix`, with or without `--force`.

| Step | Command (in `frontend/`) | Fixes | package.json change |
|---|---|---|---|
| G1a | `npm install -D vite@6.4.6` | GHSA-p4f5 (critical) on the top-level vite | `vite` range `^6.0.3` → `^6.4.6` |
| G1b | `npm update cross-spawn ws` | cross-spawn (critical/high, Windows), ws (high) | none (lockfile only) |
| G1c | `npm install -D typescript-eslint@^8.77.0` | 6 typescript-eslint entries and nested minimatch (moderate) | `typescript-eslint` `^8.72.2` → `^8.77.0` |
| G1d | `npm update postcss-selector-parser semver` | moderate ×2 | none. Check that only the 6.3.1 copy of semver moves within `^6`. |
| G2 | `npm install -D @playwright/test@1.66.1`, then `npx playwright install chromium` | playwright (high) ×2 | `"1.49"` → `"1.66.1"`. @axe-core/playwright 4.10.2 accepts `playwright-core >=1.0.0`. **Needs agent A's agreement (CI browser cache, config).** |

Coordinator decisions (2026-12-25):
- G1 is approved in principle. It will be applied after "deps unlocked".
- **G2 is not approved for this round.** It changes the browser revisions in CI and locally; only firefox-1466 and webkit-2104 are installed here. It goes to the owner as a separate decision. Until then, GHSA-7mvr-c777-76hp (high, ×2 entries) stays open. Mitigation: CI installs only `chromium`, so the branded-Chrome `curl -k` scripts never run.
- The vitest 4 and jsdom majors, mermaid 12 and the katex override are proposals only.

Expected: after G1 alone 23 → 12 entries; after G1+G2 23 → 10. The first report said 13, which was a counting error. The `vite` entry stays after G1 even though the top-level copy is fixed, because vitest still ships vite 5.4.21 copies. Remaining: R1 (vitest group, 4 critical), R3 (jsdom/parse5, 2 high) and R10 (mermaid/katex, 2 low).

**G3 majors: scope only, not applied.**

1. **vitest 2.1.9 → 4.1.12** fixes 7 entries: vitest, @vitest/mocker, tinypool, vite-node, esbuild, and the vite@5 copies. Node 22 is fine (`^20 || ^22 || >=24`).
   - Migration: config moves (`poolOptions`, `environmentMatchGlobs`, workspace → projects), `vi.fn` typing changes, and snapshot or coverage differences.
   - The suite is about 3 min locally and 16–19 min in CI. It needs its own branch and a full run.
   - vitest 3.2.7 alone fixes only GHSA-5xrq and leaves tinypool and mocker.
2. **jsdom 25 → 28.x/29.x**: the smallest version that takes parse5 `^8`. It needs a full vitest run (DOM behaviour changes). jsdom 30/31 need Node ^22.22.2.
3. **mermaid**: see Phase 4.

### Phase 3 — Applied [runtime, 2026-12-25 14:45–15:00Z, frontend/]

| Group | Command | Lockfile change (compared against the lockfile before the group) | Check after the group |
|---|---|---|---|
| G1a | `npm install -D vite@6.4.6 --no-audit --no-fund` | vite 6.4.5 → 6.4.6 only. package.json `vite ^6.0.3` → `^6.4.6`. | `npx vite --version` = 6.4.6. `tsc -b` exit 0. vitest sitePortfolioGithub, siteLocalData, siteContent: 36/36. |
| G1b | `npm update cross-spawn ws --no-audit --no-fund` | cross-spawn 7.0.6 → 7.1.2, ws 8.21.3 → 8.23.4. Nothing else. | `eslint` exit 0. vitest siteSyncSafetyUi, sitePortfolioToken: 20/20. |
| G1c | `npm install -D typescript-eslint@^8.77.0 --no-audit --no-fund` | typescript-eslint and 10 `@typescript-eslint/*` packages 8.72.2 → 8.77.0. Nested minimatch 10.2.6 → 11.0.23, brace-expansion 5.0.12 → 5.1.6, ignore 7.0.14 → 7.0.18. Added `@isaacs/nonrecursive-glob-match` 1.1.11. package.json `^8.77.0`. Same set as the dry-run. | `eslint src` exit 0. `tsc -b` exit 0. |
| G1d | `npm update postcss-selector-parser semver --no-audit --no-fund` (after a `--dry-run` showed the same set) | postcss-selector-parser 6.1.5 → 6.1.6, semver 6.3.1 → 6.3.2 (the @babel/core copy only; no 7.x copy moved), cssesc 3.0.0 removed. package.json unchanged. | `npm ls --all` exit 0. postcss-selector-parser 6.1.6 loads and parses a selector. Coordinator's final build:site exit 0. |

Whole G1 compared with the 2e52b5b lockfile: 19 versions changed, 1 package added, 1 removed.
- All of them are dev packages. Production packages: 259 before, 259 after, **0 changed**. The browser-shipped dependencies (mermaid, katex, dompurify, …) are the same versions as before.
- `npm ls --all` exit 0.
- npm 11 printed `install-scripts` notices for esbuild and fsevents, which were already installed. No install script was newly approved.

## Phase 4 — Mermaid / KaTeX (production browser, low)

- **Advisory**: GHSA-238p-pmpm-9mq7 (CVE-2026-103923), low. KaTeX `>=0.11.0 <0.18.2`, fixed in 0.18.2. Installed `katex@0.16.47` through `mermaid@11.17.2` (`"katex": "^0.16.47"`).
  - KaTeX can read options it inherits from `Object.prototype`. An inherited `trust` value turns trusted rendering on.
  - KaTeX does not cause the prototype pollution itself. It only matters when another bug has already polluted the prototype.
- **How DataForge reaches it** [review]: KaTeX is not imported directly. Mermaid lazy-loads it (`import("katex")`, the `katex-*.js` chunk of 261 KB in `dist-site/assets`) only when a diagram label contains `$$…$$`.
  - Mermaid's call is `katex.renderToString(c, { throwOnError: true, displayMode: true, output })`. `trust` is not an own property, so only a polluted prototype could set it.
  - Mermaid sanitizes the output with DOMPurify under `securityLevel: "strict"`. Both call sites set strict: `src/site/lib/mermaid.ts:11` and `src/components/ErDiagram.tsx`.
- **Who supplies the diagram text**:
  - site-authored content: 120 files with ` ```mermaid `, none with `$$` inside a diagram;
  - admin-only `custom_questions` (RLS: write requires `is_admin()`);
  - a CTE flow generated from the learner's own SQL (`VizView.tsx`), which reaches only that learner's browser;
  - ER diagrams from the learner's own dataset.

  No content written by one learner is rendered for another.
- **Real exploitability**: it needs a prototype-pollution primitive already present in the page, plus `$$` in a diagram. Even then, the output still passes DOMPurify. Judged very low.
- **Compatible transitive update**: none. mermaid 11 caps KaTeX at `^0.16`.
- **Is Mermaid 13 required?** No.
  - **mermaid 12.4.1** depends on `katex ^0.18.0`, which resolves to 0.18.11 and is fixed.
  - 12.0.0 is a breaking release: it needs ES2024 and **Safari 17.4+**, which drops older iPads/iPhones. Flowcharts, state and class diagrams re-lay out and recolour unless `layout: dagre`, `theme: default`, `look: classic` are set. It also needs Node 22.12+.
  - 13.0.0 (2026-12-16) is a ground-up rewrite into modular `@mermaid-js/diagram-*` packages.
  - Bundle sizes: unpacked mermaid 11.17.2 is 84 MB, 12.4.1 is 131 MB, 13.0.0 is 17 MB. The shipped chunk impact needs a build. It will be measured after "deps unlocked".
- **Alternative (option B)**: an npm override `"katex": "0.18.11"` under mermaid 11.
  - KaTeX 0.17/0.18 list only CSS internal-class renames as breaking. Mermaid uses `output: "mathml"` and sanitizes.
  - It is outside mermaid's declared range, so it needs a browser render test of a `$$` label before acceptance.
- **Recommendation**: defer, and **leave the exception open**. Documenting it does not resolve it.
  - Revisit when any of these happens: a pollution primitive appears in the page dependencies; learner-to-learner diagram sharing is added; mermaid 11 drops out of support; or Safari <17.4 traffic falls below the owner's threshold.
  - Proposed owner: the site owner, with the frontend maintainer.
  - Review date: 2027-03-31.

## Phase 5 — Backend PostgreSQL test guard [runtime]

- New `backend/tests/pg_guard.py`. `test_project_roles_pg.py` now has a module-scoped autouse fixture that runs **before any destructive step**. It **fails (does not skip)** when any of these is true:
  - the URL is not `postgresql://`;
  - the host is not loopback;
  - the port is 5432;
  - the database is not `postgres`;
  - it is the same server as any configured app database URL;
  - `DATAFORGE_TEST_PG_DISPOSABLE=yes` is missing;
  - at run time: the server's `SHOW port` differs from the URL or is 5432;
  - the server already holds `sqlp_*` databases other than `sqlp_sectest_*`.
- With no URL, the tests still skip, and there is no fallback to any configured database.
- Teardown removes leftover `sqlp_sectest_*` databases and roles. Before that, only each test's own `finally` cleaned up.
- `backend/tests/test_pg_guard.py`: 6 tests, including the real refusal path. A subprocess runs the PostgreSQL suite pointed at `127.0.0.1:5432` and fails with "Refusing … port 5432" before it connects.
- Results:
  - Throwaway PG 16.15 on 127.0.0.1:55441: full backend suite **219 passed** as superuser, **219 passed** as `sql_provisioner`, 0 skipped. Afterwards 0 `sqlp*` databases and 0 `sqlp*` roles were left.
  - Live refusal without the DISPOSABLE flag: confirmed.
  - The "server holds real project databases" refusal is covered by a unit test only. A live run would need creating and then dropping a database, and dropping one needs a human here.

## Phase 6 — GitHub export residual review [test, mocked GitHub and Supabase only]

| Check | Result |
|---|---|
| Token removed from state, storage, logs and errors | Yes. React state is cleared once the token is forgotten. The saved session is refreshed without it. Every console method is spied in every test and the token never appears. Messages are redacted. |
| Kept only for the two recoverable name errors | Yes: a taken name (422, nothing created) and a name DataForge rejects. Otherwise it is kept only if the refresh fails (offline), and the page says so. |
| No persistence through navigation or reload | **Gap found and fixed.** The token used to stay in the saved session until refresh or sign-out when the learner left without exporting. Now `pagehide` (reload, close) runs `scrubSavedGithubToken()` synchronously. Leaving for another page runs `forgetGithubToken`, deferred one tick so StrictMode's dev remount does not count, with a scrub as fallback. A fresh client after the scrub is still signed in. |
| Public/private distinct | Yes: `public_repo` vs `repo`. Private is the default. |
| Unexpected public repo never pushed to | Yes. Only `POST /user/repos` runs. |
| Clear warning for an empty public repo | **Fixed.** The old text also told the learner to "press Create with the same name to finish it", which was wrong here. `describeExportFailure` now says "WARNING: this repository is PUBLIC. It holds only GitHub's starter README and none of your work. … make it private or delete it", and does not offer a retry. |
| Retry uses the same repo | Yes (`sqlp.gh.pending`). It is now **bound to the signed-in account**: another account's record in the same tab is ignored, and removed once the session is known. A sign-out clears it and the saved selection. |
| Concurrent retries | **Fixed.** `runGithubExport` holds a lock: a second call while one runs returns `cancelled` without asking or calling GitHub. The test asserts 1 POST and 1 PATCH for two parallel calls, and that the lock is released after a failure. |
| Failure after create, before push completes | Handled: the repository is remembered and the retry resumes it (existing tests). |

`sqlp.gh.pending` and `sqlp.gh.pick` are registered in `lib/localData.ts` as `session`. Both live in sessionStorage, which `clearLearnerData` (localStorage) does not scan. The account binding above does the sign-out and account-switch cleanup.

Tests [runtime]:
- `siteLocalData` 4, `sitePortfolioGithub` 20, `sitePortfolioExport` 5, `sitePortfolioToken` 10, `siteSyncSafetyUi` 10, `siteGithubScope` 3: **52/52 passed**.
- `tsc -b` exit 0. ESLint on the changed files: 0 problems.

## Phase 7 — Validation after G1 [runtime, 2026-12-25]

These were run on the final tree: all agents' changes plus G1. Commands ran in `frontend/` unless noted.

| Check | Command | Exit | Result |
|---|---|---|---|
| Type check | `npx tsc -b` (15:30Z) | 0 | no errors |
| Lint | `npx eslint src` (15:32Z) | 0 | 0 problems |
| Production build | `npm run build:site`, `check:prerender`, `check:bundle`. **Coordinator** ran them (shared dist-site). | 0 / 0 / 0 | Two builds: after G1a–c, and final after G1d. |
| Bundle size (gzip) | `node scripts/check-bundle-size.mjs` | 0 | Entry JS: 2e52b5b 279,927 → G1a–c 280,237 → final 280,237 (budget 285,000). Entry CSS: 44,028 → 44,046 → 44,046 (budget 47,000). G1d did not change the output. The +310/+18 B against 2e52b5b include every agent's source changes. No build of the agents' tree without G1 was made, so the G1a–c share is not isolated. |
| Lazy chunks | sizes in `dist-site/assets` | — | `katex-C5jXJg4s.js` 261,329 B: same file and same hash as 2e52b5b. `mermaid.core` 617,759 B raw (gzip 144,758 → 144,750), new hash. `mermaid` wrapper 1,307 B. |
| Full unit suite | full vitest (PATH=../.venv-daily/bin). **Coordinator** runs it to avoid two competing runs. | — | Totals are reported by the coordinator. |
| GitHub export, local data, editors | `npx vitest run --maxWorkers=2` on sitePortfolioGithub, sitePortfolioExport, sitePortfolioToken, siteGithubScope, siteLocalData, editorCodeMirror, editorEngine | 0 | 7 files, **77/77** passed |
| Printed and handwritten VKL, PDF | `npx vitest run --maxWorkers=2` on dualPrintedPdf, dualEngine, handwrittenNotes, dualRenderFixes, klibExport, rendererPdfFonts, klibDiagrams, klibToVisualNote | **1** | 8 files, **6038 passed, 2 skipped** (both in handwrittenNotes). Exit 1 comes from **2 unhandled `write EPIPE` errors**, not from a failing test (details after this table). |
| VKL and PDF in a browser | `E2E_BASE_URL=http://127.0.0.1:4730 E2E_CHANNEL=chrome npx playwright test e2e/dual-integration.spec.ts e2e/klib-export.spec.ts --project=desktop --workers=2 --grep-invert screenshots --output=<scratch>` | 0 | **12/12** passed. Covers printed and handwritten switcher, split view, the merged PDF and ZIP (files parsed with pdf.js and fflate), concept PDF, study and subject pack PDFs, and cancel/failure reporting. |
| Mermaid ER diagram in a browser | same, `e2e/phase6-datasets.spec.ts --grep "ER diagram" --workers=1` | 0 | **1/1** passed. The screenshot test was not run. |
| Mermaid and KaTeX in a browser | `node scratchpad/deps/render_check.mjs <frontend> http://127.0.0.1:4730` (system Chrome, DOM assertions, no screenshots) | 0 | **7/7**. Checks: <br>1. On `/projects-lab/airflow-etl-pipeline` every ```` ```mermaid ```` block renders an SVG (1/1, 6 nodes), and KaTeX is not loaded. <br>2. A `$$x^2+\sqrt{y}$$` label rendered through the site's own `renderMermaidIn` chunk gives MathML (2 `<math>`) and loads `katex-C5jXJg4s.js`. <br>3. An untrusted `$$\href{javascript:…}$$` label does **not** become a link, and the SVG holds no `<script>`. <br>4. No page errors. |
| SQL/Python editor e2e | In the coordinator's e2e gate sets (run in parallel). | — | Reported by the coordinator. |
| Backend security | `pytest` with Python 3.13.9 (sec-backend venv), throwaway PG 16.15 on 127.0.0.1:55441, `DATAFORGE_TEST_PG_DISPOSABLE=yes` | 0 / 0 / 0 | No PG: 211 passed, 8 skipped. PG as superuser: **219 passed, 0 skipped**. PG as `sql_provisioner`: **219 passed, 0 skipped**. Afterwards 0 `sqlp*` databases and 0 `sqlp*` roles were left. Cluster stopped. |
| Production dependency audit | `npm audit --omit=dev --json` (15:02Z) | 1 | **2 low** (mermaid, katex). Unchanged. |
| Full dependency audit | `npm audit --json` (15:02Z) | 1 | **12**: 3 critical, 4 high, 3 moderate, 2 low (was 23: 4/5/12/2). |

About the EPIPE errors in the VKL batch:
- Source: `src/test/exampleRunners.ts:27` (committed in a4593d7, not changed in this round).
- `runPy` calls `child.stdin.end("")` on the spawned Python process without an `error` handler. A child that closes stdin first makes Node throw an uncaught EPIPE.
- It is a harness race, made more likely by machine load (the coordinator's full vitest and e2e ran at the same time). G1 did not touch Node, vitest or Python.
- Proposed one-line fix for the file's owner: `child.stdin.on("error", () => {})` before `end`.

## Phase 8 — Security summary

| | Critical | High | Moderate | Low | Total |
|---|---|---|---|---|---|
| Original (2e52b5b, all deps) | 4 | 5 | 12 | 2 | 23 |
| Remediated by G1 | 1 (cross-spawn) | 1 (ws) | 9 (typescript-eslint ×6, minimatch, postcss-selector-parser, semver) | 0 | 11 |
| Remaining (all deps) | 3 (vitest, tinypool, vite@5 copies under vitest) | 4 (@playwright/test, playwright, jsdom, parse5) | 3 (@vitest/mocker, vite-node, esbuild@0.21) | 2 (mermaid, katex) | 12 |
| Production (`--omit=dev`) | 0 | 0 | 0 | 2 | 2, unchanged |

On the top-level vite: GHSA-p4f5 (critical, dev-server RCE) is fixed in the `vite` the project runs (6.4.6). npm still lists a `vite` critical entry only because vitest 2 carries its own vite 5.4.21 copies (`vitest/node_modules/vite`, `vite-node/node_modules/vite`), which have no 5.x patch.

Independent root causes:
- 10 at the start.
- Fixed: 6 (R2 top-level vite, R4 ws, R6 cross-spawn, R7 typescript-eslint/minimatch, R8 postcss-selector-parser, R9 semver).
- Remaining: 4.
  - **R1 vitest 2**: 3 critical, 3 moderate. Fix: vitest 4.1.12, a major; proposal.
  - **R3 jsdom 25/parse5**: 2 high. Fix: jsdom 28/29, a major; proposal.
  - **R5 playwright 1.49**: 2 high. Fix: 1.66.1, not approved this round; with the owner.
  - **R10 mermaid 11/katex 0.16**: 2 low, production. Fix: mermaid 12.4.1 (major) or a katex override; deferred, exception open, review date 2027-03-31.

Production vs development exposure:
- The only findings in browser-shipped code are the 2 low katex/mermaid entries.
- Exploiting them needs prototype pollution already present in the page, plus a `$$` label. In the browser check, the default `trust=false` held and the output was sanitized.
- All other remaining findings run only in development, tests or CI. Mitigations:
  - vitest UI/API is not exposed, and nothing runs on Windows;
  - tinypool needs prior prototype pollution inside the test process;
  - jsdom/parse5 parse only first-party test HTML;
  - CI installs only `chromium`, so the Playwright `curl -k` scripts never run.

  These are recorded as context. They do not lower the published severities.

Not done in this round, by decision: G2 (Playwright), the vitest 4 / jsdom 28+ majors, and mermaid 12 or the katex override. Writing them down here does not resolve any of them.
