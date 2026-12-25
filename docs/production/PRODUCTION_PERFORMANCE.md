# Production performance

Measured, not estimated. Every number below comes from a command run on 2026-12-25 against the production site
(https://dataforge.dataforge-learn.workers.dev, build `2e52b5b`, deploy run 51764255579) or against the same commit's production
build served locally by `scripts/serve-dist.mjs` on http://127.0.0.1:4730. Client: the audit Mac (residential link, about
90 ms TCP connect to the Cloudflare edge). GitHub runners sit on a much faster network, so CI numbers are lower (see §3).

## 1. HTTP timing: production vs local build

`curl -s --compressed -o /dev/null -w '%{time_namelookup} %{time_connect} %{time_appconnect} %{time_starttransfer} %{time_total}'`,
5 samples per path, each sample a new connection (cold DNS/TCP/TLS, as for a first visit). Milliseconds. "TLS" is the
handshake alone (appconnect - connect). Bytes are what the server sent (compressed when the server compresses).

| Path | Bytes (live) | Connect med | TLS med | TTFB med / max | Total med / min / max | Local total med |
|---|---|---|---|---|---|---|
| `/` | 44,431 | 93 | 205 | 515 / 781 | 641 / 514 / 1,605 | 11 |
| `/questions/q01-product-revenue` | 23,498 | 89 | 206 | 711 / 1,173 | 729 / 520 / 1,805 | 1 |
| `/assets/site-DfckuVRW.js` (entry) | 281,793 | 101 | 213 | 761 / 827 | 1,617 / 1,304 / 1,815 | 2 |
| `/assets/pglite-Djh-vrdJ.wasm` | 3,761,698 (zstd; 10.5 MB raw) | 94 | 203 | 662 / 806 | 7,086 / 4,262 / 10,936 | 14 |
| `/assets/pglite-CB2rjG_k.data` | **6,248,214 (uncompressed)** | 95 | 404 | 782 / 1,745 | **10,095 / 7,499 / 17,582** | 12 |
| `/assets/initdb-BOrRGPBe.wasm` | 136,061 | 96 | 211 | 557 / 687 | 933 / 929 / 1,060 | 2 |
| `/data/northwind.sql` | 38,653 | 88 | 219 | 698 / 1,054 | 917 / 676 / 2,535 | 1 |

Headers (`curl -sI`): HTML `cache-control: public, max-age=0, must-revalidate`, `cf-cache-status: HIT`; `/assets/*`
`public, max-age=31536000, immutable` (HIT, except one MISS on the PGlite wasm); `/data/*` `public, max-age=3600`; `/sw.js`
`no-cache`. These match `frontend/public/_headers`.

Findings:

- **TTFB.** Median 515-782 ms, worst sample 1,745 ms. About 300 ms of it is TCP + TLS on a cold connection from this client;
  the rest (~200-450 ms) is edge time to first byte. The HTML is an edge-cache HIT, so this is not origin work.
- **The PGlite file system image is served uncompressed.** `pglite-*.data` has no `Content-Type` header at all (`_headers` sets
  one for `*.wasm` only), and the edge does not compress it: 6.25 MB on the wire. `gzip -6` makes it 1.84 MB (-71%). The
  wasm next to it is served with `content-encoding: zstd` (10.5 MB to 3.76 MB). On this link the `.data` file alone took
  7.5-17.6 s; the database cannot start before it has arrived.
- Local serving (no network, no compression) is 1-28 ms for every file, so locally the engine download is negligible and
  only CPU time (wasm compile, `initdb`, loading the dataset) remains.

## 2. Instrumented q01 pass against production

Probe: `frontend/e2e/support/timing-q01.spec.ts` with the helper `frontend/e2e/support/timing.ts` (test-only; Navigation
Timing, Playwright per-request timing including the PGlite worker's requests, wall-clock phases; it attaches `timing.json`
to the report and sends nothing anywhere). Desktop, system Chrome, `--retries=0`. Opt-in with `E2E_TIMING=1`.

PGlite starts only when the workspace gets focus or a pointer press (`PracticePanel.tsx` `wantDb`), and **Submit is enabled
before the database has started** (17-40 ms after the editor appears in every run). "Submit enabled" is not a readiness
signal; the probe (from its second version on) focuses the editor and waits for the status pill's "Ready ·".

| Phase, ms | Live run A (first probe version) | Live run B | Live run C | Local :4730 |
|---|---|---|---|---|
| Page load (goto + hydration) | 4,788 | 6,633 | 14,128 | 518 |
| Navigation TTFB / DOMContentLoaded | 809 / 4,154 | 2,561 / 5,212 | 3,883 / 11,689 | 8 / 194 |
| Editor ready | 2,321 | 6,485 | 11,988 | 1,941 |
| Database ready (engine download + start) | not separated: the first Run paid it (18,124 incl. the Run) | **> 180,000, timed out** | **> 180,000, timed out** | 2,931 |
| Invalid SQL Run, after engine ready: "SQL Error" shown | (in the 18,124 above) | not reached | not reached | 225 |
| Grade, correct (reference) | 303 | | | 231 |
| Grade, wrong: order differs (2 inputs) | 235, 980 | | | 158, 1,014 |
| Grade, wrong: rows differ / refused (5 inputs) | 609-1,225 | | | 489-1,074 |
| Assertion (verdict visible) | 8-16 | | | 6-23 |
| Whole test | 31,825 | 193,221 (failed) | 206,220 (failed) | 15,300 |

Run A downloads (request start to last byte): `pglite.worker` 532, `libpg-query` wasm 672, `northwind.sql` 578, `initdb`
wasm 1,523, `pglite` wasm 6,129 (cf MISS), **`pglite` data 14,579 (cf MISS)**. Engine ready came ~2.7 s after the last byte.
Runs B and C (about 20 min later): the worker, `northwind.sql` and `initdb` arrived (initdb took 28,351 ms in run C, for 136 KB)
but the `pglite` wasm and data did not finish within 180 s, so the database never became ready.

Grading is not the bottleneck: a correct submit is 0.2-0.3 s end to end in the browser on both targets. Wrong-answer submits
take ~1.0 s (five of seven inputs 1.0-1.2 s, both targets), against 16-20 ms for the grader core measured by Agent E (§5.1):
roughly 1 s of each wrong submit is spent outside the comparison (presumably building the feedback). Reported to the app
owner, not changed here.

### 2.1 Is the `.data` stall the missing content type?

Interleaved curl samples, 2026-12-25 19:57-20:02 local time, 40 s limit, same client (bytes/s; `enc` = content-encoding
returned; `pop` from `cf-ray`):

| Round | `.data`, `identity` | `.data`, `gzip, br` | `.wasm`, `gzip, br` | `.wasm`, `identity` |
|---|---|---|---|---|
| 1 | 880,045 (7.1 s, complete) none SIN HIT | 444,449 (14.1 s, complete) none SIN HIT | 195,170 (18.7 s) br SIN MISS | 247,142 (stopped at 40 s, 9.9 of 10.5 MB) none SIN HIT |
| 2 | 46,846 (stopped, 1.9 MB) none SIN HIT | 82,689 (stopped, 3.3 MB) none **AMS** HIT | 98,204 (37.2 s) br SIN MISS | 401,680 (26.1 s, complete) none **AMS** HIT |
| 3 | 181,863 (34.4 s, complete) none AMS HIT | 152,327 (stopped, 6.09 MB) none SIN MISS | 149,128 (24.5 s) br SIN MISS | 31,706 (stopped, 1.3 MB) none SIN MISS |

Earlier in the afternoon (§1) the same `.data` took 7.5-17.6 s and the wasm 4.3-10.9 s; an extra sample just before this table
moved the wasm at 916,323 B/s once and at 34,567 B/s the next time.

Conclusions:

1. **The stalls are throughput variance between this client and the Cloudflare edge, not something specific to `.data`.**
   The wasm, which has a content type and is compressed, stalled the same way (31,706 B/s, round 3), and `initdb` (136 KB)
   took 7-28 s in the slow period. The same file varied by more than 25x within minutes, requests were served from Singapore
   and from Amsterdam alternately, and the wasm was often a cache MISS at the edge. The client link was also shared with five
   other agents' test runs and installs. CI runners are on a different network: the live check in deploy run 51764255579
   took 15.2 s for all three tests.
2. **The missing content type makes it worse, by size.** The edge never compressed `.data` for any `Accept-Encoding`
   (`enc=none` in every sample; the wasm gets `br`/`zstd`). Workers static assets send no `Content-Type` for the `.data`
   extension and `frontend/public/_headers` sets one only for `*.wasm`. Compressed, the file would be 1.84 MB instead of
   6.25 MB (gzip -6), i.e. 4.4 MB less to move through a slow link on every cold start.
3. Proposal (app/hosting, not in this agent's files; needs a deploy to verify): add
   `/assets/*.data` with `Content-Type: application/octet-stream` to `frontend/public/_headers` so the type is explicit.
   Whether Cloudflare then compresses it is **not verified**: `application/octet-stream` is not normally on the edge's
   compressible list. If it stays uncompressed, the reliable alternative is to ship the bundle pre-compressed and decompress
   it in the worker (`DecompressionStream("gzip")`) before handing it to PGlite, or to serve it under a compressible type.
   Either needs a measured before/after on the deployed site.
4. Local (`:4730`): the `.data` arrives in 5-54 ms and the whole engine starts in ~2.9 s; there is no stall to compare.

## 3. Why the live P0 run took an hour

That run was not reproduced as such; what was measured explains it:

- The specs give each step long limits: `openQuestion` 120 s for Submit, `submitCounted` 60 s per grade, the matrix test 360 s,
  runtime tests 240 s, and one retry. When the client-to-edge link is slow, a test does not fail fast, it runs to the end of its
  limit, and its retry does the same. Every fresh browser context downloads the engine again (~10 MB on the wire; the
  Playwright context has an empty cache), so each test pays the slow link anew.
- On this machine at 20:05-20:17 local time, the post-deploy live check (3 tests, desktop, no retries) took **725 s wall and
  failed all three**: home `page.goto` hit the 90 s test limit, and on the SQL and Python pages the code editor did not appear
  in 240 s. The same spec against the local build passed the SQL test in 10.4 s (the Python test failed there too after
  120 s, waiting for Pyodide, which is downloaded from its CDN). In CI the same live check took 15.2 s (run 51764255579).
- The timing probe in the same period: database never ready in 180 s, twice (§2).

So the hour is infrastructure (client network to the edge, plus CDN for Pyodide) multiplied by long per-step limits and
retries, not slow grading: grading is 0.2-1.2 s per submit once the engine is up. Changes made in this agent's files: the
live check now waits for the database's "Ready" status separately (180 s) and grades with a 30 s limit, waits for the editor
with its own 120 s limit, and starts only once the new build is served. App-side, the `.data` size (§2.1) is the one lever.

## 4. Proposed targets (not measurements)

| Metric | Target | Measured now (§1-§2) |
|---|---|---|
| TTFB p95, HTML | < 500 ms | not met from this client: median 515-711 ms, max 1,173 ms over 10 cold samples (incl. ~300 ms TCP+TLS); navigation TTFB 809-3,883 ms in the probe |
| Warm grading (submit to verdict, engine ready) | < 1 s | correct 231-303 ms; wrong 158-1,225 ms (most ~1.0-1.1 s): borderline |
| Invalid SQL feedback after engine ready | < 500 ms | 225 ms local; not reached live (engine did not start) |
| Live smoke (post-deploy) | < 10 min | CI: 15.2 s tests, 155 s job (run 51764255579); this client: 725 s, failed (§3) |
| Retry-dependent P0 passes | 0 | 0 of 150 local executions without retries; 0 in deploy run 51764255579 (docs/production/CI_AND_REGRESSION.md §6) |

## 5. Grading and engine timing

Measured 2026-12-25 on the integrate/sec-reg worktree (HEAD 2e52b5b plus this round's uncommitted changes), macOS, Node 26.12,
PGlite 0.5.10 in process. Five other agents ran test suites on the same machine at the same time, so wall-clock numbers are
noisy upward. Nothing in the app was instrumented for this: the phase timings come from a test-only measurement
(`frontend/src/test/siteGradingTiming.test.ts`, `performance.now()` around each phase, printed as one `GRADING_TIMING` line).
No telemetry was added and nothing is transmitted.

### 5.1 Phase timings, q01 (5 runs of the timing test, each with 5 submits)

| Phase | What it covers | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 |
|---|---|---|---|---|---|---|
| ready | `new PGlite()` + Northwind loaded (cold, in process) | 3216 ms | 2020 ms | 1918 ms | 1580 ms | 1952 ms |
| prepare | `derivePolicy(reference)` (once per question) | 68 ms | 54 ms | 59 ms | 53 ms | 95 ms |
| execute (reference) | one rolled-back `runRaw`, median of 5 | 4.0 ms | 2.8 ms | 2.9 ms | 2.5 ms | 3.3 ms |
| execute (learner) | `runRaw` with the policy, median of 5 | 8.5 ms | 7.3 ms | 9.1 ms | 7.5 ms | 9.9 ms |
| compare | `compareResults` on 75 rows, median of 5 | 0.3 ms | 0.3 ms | 0.3 ms | 0.3 ms | 0.3 ms |
| submit, correct | whole `submit()` incl. hidden rows, median of 5 | 36.4 ms | 33.5 ms | 33.0 ms | 30.5 ms | 39.2 ms |
| submit, wrong | whole `submit()` (stops after the visible check), median of 5 | 19.9 ms | 17.6 ms | 19.0 ms | 16.1 ms | 19.3 ms |

A correct submit costs about twice a wrong one because only a visible pass runs the hidden test (reference and learner again on
the hidden rows). The slowest single correct submit in the 25 measured was 53.7 ms. Start-up (ready) dominates everything:
in the browser it is the worker download plus dataset load, budgeted by `STARTUP_TIMEOUT_MS` (60 s) separately from the 8 s
query budget (`QUERY_TIMEOUT_MS`).

### 5.2 Repeated grading suites (stability)

`siteGradingAuditFix` + `siteClauseDiff` + `siteGradingCoverage` + `siteClauseDiffCertainty`, run 5 times back to back:

| Run | Tests | Vitest duration | Wall |
|---|---|---|---|
| 1 | 140/140 passed | 13.9 s | 15 s |
| 2 | 140/140 passed | 37.4 s | 41 s |
| 3 | 140/140 passed | 29.2 s | 34 s |
| 4 | 140/140 passed | 22.5 s | 24 s |
| 5 | 140/140 passed | 19.2 s | 22 s |

700 of 700 test executions passed, with no retries. The duration spread (14 to 37 s) follows the load from the other agents'
runs, not the grader: the in-test submit timings above stayed within 30 to 54 ms throughout.

### 5.3 Does an SQL-only route load Pyodide? No.

Playwright (Chrome channel) against the production build of 2e52b5b served at `http://127.0.0.1:4730`. For each route a fresh
context loaded the page to network idle, clicked Run, waited 6 s, clicked Submit when present and waited 6 s more. Every request
URL was recorded and matched against `/pyodide/i`.

| Route | Requests | Pyodide requests | PGlite / wasm requests |
|---|---|---|---|
| `/questions/q01-product-revenue` | 108 | 0 | 4 |
| `/playground` | 82 | 0 | 4 |
| `/` | 30 | 0 | 0 |
| `/practice/python/cart-line-total` (positive control, Run Script clicked) | not counted | 6 (`pyodide.worker-*.js`, `pyodide.mjs`, `pyodide-lock.json`, `python_stdlib.zip`, `pyodide.asm.wasm`, ...) | 1 |

The positive control shows the match works; the SQL routes never request Pyodide, before or after running and submitting.
