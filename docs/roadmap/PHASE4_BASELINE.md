# Phase 4 baseline (before any visual change)

Branch `phase4/motion-experience`, base `origin/main` `5e579ef`. Measured by the foundation agent on the production build of that base (nothing in a route page had changed; only the unused foundation files existed). Raw data, every run: `docs/roadmap/data/phase4-baseline.json`. The script: `frontend/scripts/measure-motion.mjs`.

## How it was measured

| Item | Value |
| --- | --- |
| Build | `VITE_SITE_URL=https://dataforge.dataforge-learn.workers.dev node scripts/build-site.mjs`; no Supabase variables (sign-in is absent in this build, which does not affect these routes); 1,159 pages prerendered |
| Server | `scripts/serve-dist.mjs` (real `_headers`, no compression: gzip sizes below are computed, not transferred) |
| Browser | System Chrome 158.0.8127.89 through Playwright, fresh context per run (cold cache), service workers blocked, dark colour scheme, no reduced motion |
| Machine | Apple M5, 10 cores, macOS; load average 4.3 when the baseline started (the owner's own browser and other agents were running, so absolute numbers are noisy; compare medians from the same machine). The baseline ran with the machine on normal power: every route except `/daily` held 16.7 ms frames, which cannot happen in Low Power Mode (see the warning below) |
| Profiles | **desktop** 1440x900, no throttling. **mobile** 390x844, device scale 3, touch, **CPU slowed 4x** (CDP). Network is not throttled (localhost), so LCP and TBT reflect parse and execute cost, not the network |
| Runs | 3 per route and profile; the table shows the median |
| LCP, CLS, FCP | `PerformanceObserver` (`largest-contentful-paint`, `layout-shift` without recent input, `paint`), read 1.5 s after load and network idle |
| TBT | Sum of (long task duration minus 50 ms) for long tasks that end after first contentful paint, until the same read point. This is a Lighthouse-style estimate, not Lighthouse |
| JS | Every `.js` response the page requested: raw bytes, and gzip bytes computed from the body. Counts the entry chunk, route chunks and Monaco/Pyodide loaders the page pulls in |
| Frame sample | After the read point: `requestAnimationFrame` intervals while a scripted mouse zig-zag (36 moves over a 6x6 grid, 25 ms apart) and then a wheel scroll (10 steps of 260 px down, then back up, 60 ms apart) run. About 200 frames per run |
| Lighthouse | Not used: it is not installed (not in `node_modules`, no global install) and the work must run offline |

Run it again (same machine, note what else is running):

```
cd frontend && VITE_SITE_URL=https://dataforge.dataforge-learn.workers.dev node scripts/build-site.mjs
node scripts/measure-motion.mjs --label after --runs 3 --out /path/outside/repo/after.json
node scripts/measure-motion.mjs --reduced --routes /,/daily ...   # reduced motion: gsapRequested must stay false
```

Options: `--dist`, `--port` (default 5411), `--routes`, `--profiles`, `--runs`, `--url` (use a server that is already running), `--gsap-pattern`. The result JSON also carries `gsapRequested` per route (true if any script response contains GSAP 3.15.1 and ScrollTrigger), so the same script proves "never loaded under reduced motion" and "loaded only where a scene exists".

## Entry chunk and bundle (current build)

| Chunk | Raw | Gzip |
| --- | ---: | ---: |
| Entry `site-*.js` (what every page loads first) | 3,655,384 B (3,569.7 KiB) | 1,089,074 B (1,063.5 KiB) |
| `site-*.css` | 119,246 B | n/a |
| Largest lazy chunks | `pdf.worker` 1.40 MB, `pdf.worker.min` 1.33 MB, `pglite.worker` 1.25 MB, `cynefin` 691 KB, `mermaid.core` 618 KB, `cytoscape` 444 KB, `PdfViewer` 369 KB | |

The contract text says 3.57 MB raw and 1.09 MB gzip for the entry: the same build (3.57 is KiB divided by 1000, 1.09 is bytes divided by one million). The "JS raw KB" and "JS gzip KB" columns below are KiB (bytes divided by 1024).

## Per-route metrics, current build

`/projects` in the brief does not exist as a page: the Project Lab route is `/projects-lab` (and `/projects-lab/:slug`). `/projects` serves the 404 page (a real baseline for that, kept in the data file, but not the Project Lab). Use `/projects-lab` for Phase 4 comparisons.


**desktop**

| Route | LCP ms | FCP ms | CLS | TBT ms | Long tasks (n / ms) | JS raw KB | JS gzip KB | JS files | Frame p50 / p95 ms | Frames over 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 388 | 312 | 0 | 41 | 1 / 93 | 3575 | 1065 | 2 | 16.7 / 16.7 | 1 of 222 |
| `/dashboard` | 388 | 388 | 0.0239 | 0 | 1 / 115 | 3575 | 1065 | 2 | 16.7 / 16.8 | 1 of 209 |
| `/questions` | 380 | 380 | 0.0014 | 0 | 1 / 122 | 3575 | 1065 | 2 | 16.7 / 16.8 | 1 of 227 |
| `/questions/q01-product-revenue` | 372 | 372 | 0.0104 | 81 | 2 / 226 | 7926 | 2208 | 18 | 16.7 / 16.7 | 2 of 206 |
| `/practice/python/chunk-generator` | 364 | 364 | 0.0954 | 82 | 2 / 230 | 7576 | 2114 | 17 | 16.7 / 16.7 | 1 of 209 |
| `/daily` | 380 | 380 | 0.0197 | 0 | 1 / 96 | 3595 | 1073 | 4 | 16.7 / 33.3 | 11 of 202 |
| `/projects` | 344 | 344 | 0.0032 | 0 | 1 / 93 | 3575 | 1065 | 2 | 16.7 / 16.8 | 1 of 208 |
| `/projects-lab` | 364 | 364 | 0 | 0 | 1 / 108 | 3575 | 1065 | 2 | 16.7 / 16.8 | 1 of 226 |

**mobile**

| Route | LCP ms | FCP ms | CLS | TBT ms | Long tasks (n / ms) | JS raw KB | JS gzip KB | JS files | Frame p50 / p95 ms | Frames over 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | not reported | 684 | 0 | 378 | 2 / 478 | 3575 | 1065 | 2 | 16.7 / 16.8 | 5 of 214 |
| `/dashboard` | 688 | 688 | 0.0095 | 390 | 2 / 490 | 3575 | 1065 | 2 | 16.7 / 16.8 | 1 of 208 |
| `/questions` | 736 | 736 | 0 | 453 | 2 / 553 | 3575 | 1065 | 2 | 16.7 / 16.8 | 1 of 224 |
| `/questions/q01-product-revenue` | 688 | 688 | 0.1537 | 458 | 2 / 558 | 7926 | 2208 | 18 | 16.7 / 16.8 | 10 of 214 |
| `/practice/python/chunk-generator` | 624 | 624 | 0.031 | 1086 | 4 / 1286 | 7576 | 2114 | 17 | 16.7 / 16.7 | 1 of 220 |
| `/daily` | 636 | 636 | 0.0337 | 385 | 2 / 485 | 3595 | 1073 | 4 | 16.7 / 16.8 | 3 of 212 |
| `/projects` | 572 | 572 | 0 | 340 | 1 / 390 | 3575 | 1065 | 2 | 16.7 / 16.8 | 3 of 205 |
| `/projects-lab` | 616 | 616 | 0 | 353 | 2 / 453 | 3575 | 1065 | 2 | 16.7 / 16.8 | 1 of 224 |


## What the baseline shows

- **Entry chunk** is 3,655,384 B raw and 1,089,074 B gzip for every route. Routes that open an editor add Monaco and the worker loaders: `/questions/q01-product-revenue` 7.9 MB raw (2.2 MB gzip), `/practice/python/chunk-generator` 7.6 MB raw (2.1 MB gzip), 17 to 18 script files.
- **Frame time** is the display's 16.7 ms on every route except `/daily`.
- **Known open item reproduced: `/daily` desktop frame interval p95 is 33.3 ms** (11 of about 200 frames over 25 ms; every other route has 1 or 2). It is the same item as in `docs/MOTION_ICONS_PROJECTS_REPORT.md` section 6, still unexplained. Phase 4 must not make it worse; the daily agent should report this number before and after.
- **Mobile TBT** at 4x CPU is 340 to 460 ms on every route and 1,086 ms on the Python practice route (Pyodide and Monaco start-up, not animation). Desktop TBT is 0 to 82 ms.
- **CLS** is below 0.1 everywhere except two pre-existing cases: `/questions/q01-product-revenue` on the mobile profile **0.154** and `/practice/python/chunk-generator` on desktop **0.095** (just under the 0.1 line; mobile 0.031). These come from the editor and results panels appearing, not from motion. Phase 4 must not add to them.
- **LCP** is 344 to 388 ms on desktop. On the mobile profile it is 572 to 736 ms, except `/` where **Chrome reports no LCP entry at 4x CPU in any of the 9 loads** (the scripted run retried each sample up to 3 times). For `/` on mobile use FCP (684 ms) as the comparison number.
- **No horizontal overflow** at 390 px on any route (`overflowX` is 0 in the data), and no console errors other than the expected 404 on `/projects`.

## Entry chunk, before and after the foundation (full production builds)

| Build | Entry raw | Entry gzip | GSAP in the build |
| --- | ---: | ---: | --- |
| Base `5e579ef` (the baseline above) | 3,655,384 B | 1,089,074 B | none |
| With the foundation (this branch, no page uses it yet; Settings gained one row) | 3,655,727 B | 1,089,164 B | none (nothing imports it, so the bundler drops it) |
| Worst case: a probe imports the whole foundation statically from the entry (`scripts/check-anim-lazy.mjs`) | 3,668,654 B (+13,270 B raw, +5,098 B gzip) | 1,094,172 B | `index-*.js` 71,281 B raw / 28,097 B gzip and `ScrollTrigger-*.js` 44,091 B raw / 18,291 B gzip, both lazy; the entry contains no GSAP and no eagerly loaded chunk does |

So the as-built entry grew by 343 B raw and 90 B gzip (the Settings row), and a page that statically imports the foundation costs at most about 13 KB raw (5 KB gzip) of its own code in the entry while GSAP (about 115 KB raw, 46 KB gzip) stays in lazy chunks loaded only for visitors who can animate.

## Reading the numbers

- Medians of 3. Frame p95 only takes the values 16.7, 16.8 or 33.3 on this display; a change from 16.8 to 33.3 means at least 5% of frames were late. Treat LCP, TBT and CLS differences under about 15% as noise unless a second run repeats them (a proper noise floor needs a clean second run; see the warning).
- **Warning: macOS Low Power Mode invalidates a run.** Later in the session the machine dropped to 18% battery and entered Low Power Mode. A re-run of the same unchanged pages then gave LCP 2.1 to 3.0 s and a frame p95 of 33 to 67 ms with 135 of about 200 frames late on `/` and `/daily`: Chrome was capped near 30 fps. That re-run was discarded, so there is no "after" column yet, and no number in this file comes from it. The script now records `lowPowerMode`, `onBattery` and `battery` in the result and prints a warning. Plug in and turn Low Power Mode off before the after-run.
- Do not compare with the earlier report's numbers (different build, different machine load, desktop frame time there was measured with about 100 frames).
- Re-measure with the user's own browser load noted. Close other heavy applications for a cleaner comparison.
