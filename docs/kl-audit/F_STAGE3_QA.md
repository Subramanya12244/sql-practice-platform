# F. Knowledge Library: export feature (stage 2) and QA (stage 3)

Agent F, 2026-12-11. Worktree `feature/knowledge-library` (base `2df7715`), tree stable (every builder reported done).
No commit, push or deploy. Private build `dist-site-f`, served with `node scripts/serve-dist.mjs dist-site-f --port 4196`.
Playwright 1.49.1, channel chrome, service workers blocked. Raw logs: `/private/tmp/claude-501/s/043377805808/scratchpad/stage3/`.
Screenshots: `docs/kl-audit/qa/stage3/`.

## 1. Export feature (delivered, CP6)

| Need | Delivered |
|---|---|
| One concept note as PDF | Concept page action row: **Download PDF** (progress label, Cancel, error + Try again, "Saved <file>: N pages, K KB"). |
| Subject study pack | Subject page section "Download and study packs": every published concept note of the subject, plus tick-boxes for the subject's existing Visual Notes groups (overviews / dataset notes / problem notes, with counts). |
| Multi-select | Local pack tray `sqlp.klib.pack.v1` (validated, deduplicated, max 200): **Add to study pack** and **Add with deeper reading (n)** on concept pages, a per-note checklist on subject pages, "Add" per subject on the hub, remove (x) / Clear in the tray on hub and subject pages. |
| Combined PDF / ZIP | Existing pipeline: `buildStudyBook` (numbered parts of 40) and `buildNotesZip` (CONTENTS.txt), worker + pdfmake, concept notes through D's `toVisualNote`. No third PDF stack. |
| Preview before export | Dialog lists every item (title, kind, ≈ pages). Each row has **Preview**: that note is rendered alone and shown with pdf.js (`PdfViewer`, the real PDF bytes). After the build, the built PDF is previewed before Save. |
| Progress, cancel, errors, summary | "n of N" bar + label, elapsed time, Cancel (terminates the worker), per-note build failures listed, summary "Ready: X of Y items, P pages, size, time, k excluded, f failed". |
| Never skip silently | Every item is classified before the build. Items without a PDF path (theory-note pages, guides, Daily lessons, mind maps, tools, an unpublished/removed concept id) are listed as **Excluded before download** with the reason. The PDF cover says "Not in this PDF (k selected items without a PDF version): Title (id): reason; …". CONTENTS.txt has a "Not included (no PDF version, excluded before the export):" section next to the existing "could not be loaded" one. `requested` counts them. |
| PDF quality | Unchanged Visual Notes builder: vector diagrams (DiagramSpec + vnotes blocks), native tables, highlighted code with line numbers and walkthrough marks, provenance labels, notebook styling (ruled paper option), "Page X of Y" footer. Concept-only books are branded "Knowledge Library" on the cover too. |
| Lazy | Slot = 1 small module in the lazy library chunk; dialog (4.6 KB gz), PdfViewer, pdfmake worker and fflate load on first use. Entry unchanged (see §4). CSS `?inline` via `dangerouslySetInnerHTML`. |
| Page estimate | Least-squares fit on real renders of all 52 notes (6–15 pages each): mean absolute error 0.44 page, every note within −10%/+17%. Existing Visual Notes use measured typical counts (labelled "≈"). |

Files (F-owned): `frontend/src/site/lib/klib/export.ts`, `frontend/src/site/components/klib/export/{LibraryExportSlot.tsx,ExportDialog.tsx,export.css}`,
`frontend/src/test/klibExport.test.ts`, `frontend/e2e/klib-export.spec.ts`, `frontend/e2e/klib-qa.spec.ts`.
Orchestration extension (F scope): `lib/vnotes/pdf/index.ts`: `BookOptions.excluded` / `.source`, `MissingNote.title`, `BookResult/ZipResult.excluded`
(additive; existing callers and tests unchanged).
Guest edits (marked `// F guest edit (klib)`): `lib/vnotes/pdf/doc.ts` (D) cover kicker follows the brand; `pages/KnowledgeLibraryPages.tsx` (B) the
note-page export slot moved from below the sheet into the top action row next to "Mark as read".

Unit tests `klibExport.test.ts` (10, node, real pdfmake + production fonts, pdf.js read-back, fflate):
classification + tray parsing; plan with exclusions; **sql-joins PDF**: title, every section heading, first code line of each of 5 examples,
output table header + first row, "Verified output · PGlite", diagram title, vector paths (> 20 path ops on the diagram page, 0 raster images),
"Page X of Y" on all 10 pages, no text outside page / overlaps / blank pages; python-generators + api-status-codes provenance labels;
**combined book**: cover kicker, Contents in pack order, each title again inside, exclusion + failure named on the cover, page numbers on every page,
progress ends at `render:4/4`; **ZIP**: unzipSync, files = requested (6) − excluded (2) − failed (1) = 3, every PDF parses with page numbers,
CONTENTS.txt lists each file, the failure and both exclusions with reasons; nothing-exportable selection fails with the reasons; estimate within ×1.3
on one note per subject. All 47 tests of klibExport + vnotesPdfExport + vnotesPdf + klibToVisualNote pass.

## 2. Gates (final tree)

| Gate | Result |
|---|---|
| `npx tsc -b` | pass |
| `npm run lint` | pass, 0 problems |
| vitest full (TZ=UTC, 4 threads/forks, `.venv-daily`) | 366 files: **364 passed, 2 failed**. 12,655 tests: 12,578 passed, **2 failed**, 75 skipped (623 s). See D-01, D-02. |
| `siteVisualCoverage` with `content/klib/**` tracked | **passes** (22/22) when run against a temporary git index that has `content/klib` added (`GIT_INDEX_FILE=… git add`; the real index was not touched). It fails today only because the files are untracked. |
| `DF_DIST=dist-site-f npm run build:site` | pass. **1,622 pages prerendered (1,595 in sitemap)** = baseline 1,563 + 59 library pages (hub + 6 subjects + 52 concept notes). |
| `check-prerender` | pass, no failed Suspense boundaries |
| `check-bundle-size` | pass. **Entry JS 262,977 B gzip** (contract ≤ 265,000; baseline 262,265, +712). **Entry CSS 43,334 B gzip** (≤ 46,000; baseline 43,291, +43). |
| `npm run check:klib-index` | pass, generated index current |
| `npm run check:content-registry` | pass, registry.json current |
| `python3 scripts/check_python_blocks.py` (.venv-daily) | pass: 96 blocks, 199 tasks, 0 failures |
| `scripts/qa/sweep.mjs` | **not present** in this tree (scripts/qa has a11y, contrast, perf, perf-table, phase5-perf, hint-quality-report). Replaced by the route loops in `klib-qa.spec.ts` (§3). |

Chunks (gzip): `KnowledgeLibraryPages` 48,109 B (pages + sheet + renderers + widget mount + export slot); `ExportDialog` 4,564 B; `search` (search.json) **70,276 B**,
loaded on the hub after mount (lead accepted); PDF worker 44 KB + fonts on demand; PdfViewer/pdf.js 109 KB on first preview.

## 3. e2e matrix (build `dist-site-f`)

| Area | Spec / test | Desktop 1440 | Mobile 390 | Notes |
|---|---|---|---|---|
| Hub, 6 subjects, 52 notes, /visual-notes: 200, one h1, 0 console / hydration errors, no overflow | klib-qa "every library page" | pass (60 pages) | pass (60 pages at 390) | /visual-notes hydrates with 0 errors on the final build (no #418/#423/#425) |
| 390 / 820 / 1440 overflow: hub, subject, note, search results | klib-qa "viewports" | pass | n/a (sets viewports) | |
| Internal links on every note resolve | klib-qa "every internal link" | pass: **310 distinct links from 52 notes, 0 broken** | n/a | |
| Recently viewed order + combined filters in URL + reload | klib-qa | pass | pass | |
| Search (incl. typing before hydration on 6 pages, Enter before hydration, keyboard, filters, empty state) | klib-search (E) 14 | pass | pass | |
| Contextual links: q148, q06, /visual/api, client nav, no empty box | klib-context (E) 5 | pass | pass | |
| Contextual link from SQL question (q01 → sql-joins) and Python exercise (apply-cdc-change-log → api-idempotency) | klib-qa | pass | pass | relevance note D-07 |
| Widgets: 10 widgets (D2 spec) + fallback, hydration, reduced motion, focus | klib-widgets (D2) | pass | pass | |
| Widgets: the 7 not in D2's spec (sql-group-by, py-references, py-call-stack, py-generator, py-decorator, de-airflow-dag, de-data-quality) | klib-qa "widget …" | pass (7/7) | pass | |
| Export: single, pack (deeper reading, preview, exclusions), combined PDF, ZIP, subject pack, tray remove/clear, cancel, stale/unpublished id | klib-export 4 | pass (files parsed with pdf.js / fflate) | pass (4/4) | |
| Keyboard: search → ArrowDown → Enter; Tab to Download PDF, focus visible, Enter downloads | klib-qa | pass | n/a | |
| axe wcag2a/aa/21/22aa: hub, subject, note light + dark, search results, export dialog, hub dark | klib-qa | **fail: 1 serious rule** on the note light + dark (D-03); all other states clean | n/a | |
| Dark theme (slate sheet), reduced motion (no running animation), Theme Studio fonts (body serif, code mono reach the sheet) | klib-qa | pass | pass | |
| Regression: 28 routes (25-route list + /datasets, /login, dataset note) 200, 0 console errors, no overflow; 404 for an unknown note | klib-qa | pass | pass | |
| visual-notes, a11y-axe (12 pages), a11y-basics, learn-hub-release, smoke, ux-redesign (⌘K), theme-studio, motion, daily, sql-practice-original-visualizer (run query + Visualize on question pages), story-python (Pyodide run), phase6-datasets | existing specs | **159 passed, 1 flaky, 3 skipped** (163) | not run | flaky = visual-notes study-book progress text timing (D-10), passed on retry |
| Firefox desktop / WebKit desktop / WebKit mobile (iPhone 13) | klib-qa "engine smoke" (hub search, subject, note, single PDF download), contextual links, dark + reduced motion | 8 passed, 1 flaky | | flaky = Firefox, Monaco loader error logged when leaving a question page early (D-11); passed on retry |

Final run on the final build (klib-export + klib-qa, desktop + mobile): **40 passed, 1 failed (axe, D-03), 5 skipped** (desktop-only checks on
the mobile project). Mobile klib-export + klib-search + klib-context + klib-widgets: 36/36. Desktop klib-search/context/widgets ran inside the
163-test regression batch. Every test of `klib-qa` runs with 0 console errors asserted where noted.

## 4. Defects

| ID | Sev | Owner | Where | Problem / repro | Fix |
|---|---|---|---|---|---|
| D-01 | high (CI) | B / lead (`lib/localData.ts` not assigned) | `frontend/src/site/lib/localData.ts` (LOCAL_KEYS) | `siteLocalData.test.ts` fails: `sqlp.klib.sheet.v1` (D), `sqlp.klib.pack.v1` (F), `sqlp.klib.progress.v1`, `sqlp.klib.recent.v1` (B) are not classified, so they are missing from the local-data registry (export / clear my data). | Add the 4 keys: progress, recent, pack = "learner"; sheet = "preference". |
| D-02 | medium (CI, release step) | lead | `src/test/siteVisualCoverage.test.ts:136` | Fails while `content/klib/**` (52 notes + 10 generated JSON) is untracked. Verified it passes once tracked. | Nothing to change if the files are committed; otherwise allow-list `content/klib/`. |
| D-03 | medium (a11y, serious) | D | `frontend/src/site/components/vnotes/blocks/NoteBlockView.tsx:241` | axe `scrollable-region-focusable` on `/knowledge-library/sql/sql-window-functions` (light and dark): the vnotes `table` diagram (`content/klib/sql/sql-window-functions.ts:79`) is measured at 280 px in its column, but `min-width: MIN_READABLE` keeps it wider than the box, so it scrolls sideways, and `tabIndex` was dropped after measuring. Keyboard users cannot scroll it. | Keep `tabIndex={0}` (+ aria-label) while `scrollWidth > clientWidth` after measuring (same in `SpecFigure.tsx:66`). |
| D-04 | medium (UX) | D | `frontend/src/site/components/klib/sheet/sheet.css:118` (+ `parts.tsx:82-85`) | Known item confirmed: "Sample data (runs first, in a fresh database)" is a collapsed `<details>`; `.kl-sample summary { display: inline-flex }` removes the disclosure triangle, so it reads as a heading with nothing under it (screenshots `concept-sample-data-collapsed.png`, `concept-dark-sample-data.png`). | Add a visible marker/chevron and "Show" text (or `list-style` + `display: list-item`), or render the setup open by default. |
| D-05 | low | D | `sheet.css` (sheet body padding) | Known item confirmed: sheet text starts exactly on the red margin rule (x = margin line) in light and dark (`concept-light.png`). | Add ~0.75 rem left padding to the body column right of the margin rule. |
| D-06 | low | D2 | widget code font (`components/klib/widgets/widgets.css`) | In the SQL logical-order widget, `HAVING COUNT(*) >= 2` renders as `⩾` (font ligature) (`widget-in-use.png`); learners may copy a symbol that is not SQL. | `font-variant-ligatures: none` on widget code. |
| D-07 | low | E | `frontend/src/site/lib/klib/context.ts:150-154` | Contextual links are loosely related on broad topics: q01 (INNER JOIN, GROUP BY, SUM) also lists "Stored functions and procedures"; cart-line-total (loops) lists python-debugging and python-memory-management via the broad `python:fundamentals` learning topic. | Weight learning topics below 2 when they are subject-wide, or require ≥ 1 tag/note match. |
| D-08 | low | B | `components/klib/library/parts.tsx` (subject row meta) | "1 visual notes", "1 mind maps" on the hub (`hub.png`). | Singular/plural label. |
| D-09 | low–medium | content C1/C2/C3/C4 | see §5 | Content review findings (1 medium, rest low; no high). | |
| D-10 | low (pre-existing test) | Visual Notes (E earlier) | `frontend/e2e/visual-notes.spec.ts` study-book test | Expects `/part 1 of 9/` within 5 s while the label is still "Part 1 of 9: loading note 19 of 338" under CPU load; passed on retry. | Wait for the render phase or allow 30 s. |
| D-11 | low (pre-existing) | SQL editor | question page Monaco loader | Firefox only: leaving `/questions/q01-…` before Monaco finishes loading logs `Loading "vs/nls.messages-loader" failed`. Not library code. | Ignore loader errors after unmount. |
| D-13 | medium (a11y) | D2 | `frontend/src/site/components/klib/widgets/WidgetShell.tsx:124` (and `:111`, `:115`) | Next step becomes `disabled` on the last step (Reset/Back on the first), so pressing End or Next on the second-to-last step drops keyboard focus to `<body>`; the next Home/Left goes nowhere. Seen on every widget driven by `klib-qa` (e.g. sql-group-by). | Use `aria-disabled="true"` and ignore the click, or move focus to Back/Reset when the focused button becomes disabled. |
| D-14 | low (test gap) | D2 | `frontend/e2e/klib-widgets.spec.ts:16-27` | D2's spec drives 10 of 17 widgets; the 5 wired in later by the lead plus py-generator / py-decorator are not driven there. F added them to `klib-qa.spec.ts` (all 7 pass on desktop and mobile). | Optional: move them into D2's list. |
| D-12 | info | B | search.json | 70,276 B gzip loaded on the hub after mount (lead accepted). | Optional per-subject split later. |

Fixed by F during QA (own files): page-number matching in e2e; on a phone the concept-page action row stacked three lines above the h1. The
empty live region no longer takes a row, the export buttons join the page's action row (`display: contents` on the slot wrapper, from F's
`?inline` CSS) and long labels shorten below 640 px ("Add to pack", "Add deeper reading"); see `mobile-concept-note.png`.

## 5. Manual content review (11 notes: SQL 2, Python 2, APIs 2, Data Engineering 2, Pandas/NumPy 2, devtools 1)

No high-severity defect. Every walkthrough line range checked points at the right lines; no benchmark numbers; every `run:"none"` example carries
an outputNote; diagrams tell a correct story.

Known items:
- **api-status-codes 422 phrase: not a defect.** `apis/api-status-codes.ts:181` passes the reason explicitly (`self.reply(422, "Unprocessable Content", …)`
  → `send_response(code, reason)`); urllib reads it from the status line. Run on CPython 3.12.13, 3.13.9 and 3.14.6: identical output (line 212).
  Optional comment at line 157 so nobody switches to `send_response(code)`.
- **python-async ex. 1: stable.** 20 runs (3.14.6, `-I`): one distinct output. Timers 0.1 s apart wake in deadline order; risk only with a > 100 ms stall
  between task starts in one loop iteration. Low.

Findings (owner = the content agent of the folder):
| File:line | Sev | Problem | Fix |
|---|---|---|---|
| `pandas-numpy/pandas-groupby.ts:211-213` (C3) | medium | The "why" implies `transform(lambda s: s.nlargest(2))` is invalid; on pandas 2.3.3 it silently realigns, fills NaN and turns the column float. | Say so; to select rows, rank within groups and filter. |
| `sql/sql-locks-concurrency.ts:100,113-114,122` (C1) | low | Diagram aborts Session 2; usually the backend whose deadlock_timeout fires first (Session 1 here) aborts itself; clashes with line 216 ("victim not guaranteed"). | Abort S1 or label "one session, victim not guaranteed". |
| `sql/sql-window-functions.ts:50`, table 62–63 (C1) | low | "ORDER BY required by ranking functions and LAG/LEAD": not true in PostgreSQL (`ROW_NUMBER() OVER ()` is legal, just non-deterministic). | "Needed for meaningful results". |
| `devtools/dev-docker.ts:138` (C4) | low | `RUN useradd` after `COPY . .` reruns on every code change, against the note's own cache advice (46, 148). | Move above `COPY requirements.txt .`; fix walkthrough ranges. |
| `devtools/dev-docker.ts:147` (C4) | low | "Both are metadata, not file layers": WORKDIR can add a tiny layer under BuildKit. | Qualify. |
| `devtools/dev-docker.ts:255` (C4) | low | "built twice with an empty cache" misreads (second build reuses the first's cache). | Reword. |
| `data-engineering/de-kafka.ts:51` (C3) | low | Compaction implied immediate; it is done later by the log cleaner, never on the active segment. | "eventually removed by the log cleaner". |
| `data-engineering/de-kafka.ts:113-129` (C3) | nit | c2 has no commit edge to `__consumer_offsets` though step 4 says each group commits. | Add edge. |
| `apis/api-status-codes.ts:130` (C2) | nit | Retry table row omits 408 (diagram and mistakes include it). | Add 408. |
| `apis/api-oauth2.ts:195-199` (C2) | low | Demo token endpoint does not check redirect_uri / client binding (RFC 6749 §4.1.3). | Add a walkthrough sentence. |
| `pandas-numpy/numpy-broadcasting.ts:116,121` (C3) | low | Syntax part `newaxis` has no `{newaxis}` placeholder in the template. | `"{a} {op} {b}{newaxis}"`. |

Per note: sql-window-functions accurate, excellent RANGE vs ROWS example; sql-locks-concurrency correct lock/isolation tables for PG 18;
python-async accurate (TaskGroup 3.11+, `except*`); python-memory-management accurate and clear; api-status-codes correct against RFC 9110/9111/6585/9457;
api-oauth2 strong (RFC 7636 test vector); de-kafka current (KRaft, ZooKeeper removed in 4.0, KIP-848); de-file-formats accurate, pyarrow output honestly
illustrative; pandas-groupby clear agg/transform/filter framing; numpy-broadcasting correct, verified with `np.broadcast_shapes`; dev-docker accurate
(PG 18 data path, `service_healthy`, EXPOSE vs `-p`).

## 6. Browser coverage

- Chromium (system Chrome): full matrix above, desktop 1440 and mobile 390 (touch, mobile emulation); 820 via viewport loop.
- Firefox 1466 and WebKit 2104 (already installed for Playwright 1.49): smoke subset (hub + search, subject, concept note, single PDF download,
  contextual links, dark + reduced motion) on firefox-desktop, webkit-desktop and webkit-mobile (iPhone 13): 8 passed, 1 flaky (D-11).
  The slate sheet's `style="fill:var(--vn-…)"` choice renders in WebKit (dark test passed, sheet background dark) — D asked for this check.
- Not run on Firefox/WebKit: combined PDF/ZIP export, widgets, axe, the full page loop, existing regression specs.

## 7. Not tested

- Firefox/WebKit beyond the smoke subset (above); real iOS/Android devices; screen readers (only axe + keyboard + roles).
- Mobile project for the existing regression specs (visual-notes, smoke, daily, …): desktop only.
- Packs of more than 40 notes in the browser (parts) were exercised only by unit tests and the existing Visual Notes study-book e2e; the python
  subject pack with problem notes (131 notes) was started and cancelled, not completed.
- PDF/UA tagging and outlines (pdfmake 0.2 limits, pre-existing); PDF body fonts remain DejaVu (pre-existing gap).
- Supabase-signed-in states (no `VITE_SUPABASE_*` locally; login page presence checked only).
- `scripts/qa/sweep.mjs` (absent); backend pytest (out of scope).
