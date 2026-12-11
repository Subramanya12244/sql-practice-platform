# F. Baseline, PDF audit and QA plan (Visual Knowledge Library, stage 1)

Agent F, 2026-12-10. Branch `feature/knowledge-library` at `2df7715` (untouched). Read-only: no source file was edited.
Raw logs: `/private/tmp/claude-501/s/043377805808/scratchpad/agentF/` (`tsc.log`, `lint.log`, `vitest.log`, `vitest-rerun.log`,
`build.log`, `prerender.log`, `bundle.log`, `e2e-*.log`, `gen/` = sample PDFs, ZIP, harness `gen.ts`, `result.json`).

## 1. Baseline (CI gates, local, macOS, Node 26)

| Gate | Result |
|---|---|
| `npx tsc -b` | pass (30 s) |
| `npm run lint` | pass, 0 problems (14 s) |
| `vitest run` (TZ=UTC, 4 threads/forks) | 350 files: 347 passed, 3 failed. 12,133 tests: 10,806 passed, 1,188 failed, 139 skipped (461 s) |
| vitest rerun of the 3 files with a Python venv | **all pass**: 4 files (filter also matched `siteVisualInterview.test.tsx`), 5,005 passed, 2 skipped (290 s). So the code baseline is 350/350 files green; 0 real or flaky failures |
| `npm run build:site` | pass. **Prerendered 1,563 pages (1,536 in sitemap)**, 150 OG images (69 s) |
| `npm run check:prerender` | pass: no failed Suspense boundaries |
| `npm run check:bundle` | pass. **Entry JS 262,265 B gzip** (budget 285,000; headroom 22,735). **Entry CSS 43,291 B gzip** (budget 47,000; headroom 3,709) |

Not run here: backend `pytest`, `scripts/check_python_blocks.py`, `check:content-registry` (not in scope for F; owners run them in stage 2).

**The 3 failures are environmental, not code.** The worktree has no `.venv-daily` (CI creates it from
`frontend/src/site/content/daily/requirements.txt`). The tests fell back to system `python3`, which lacks the data packages:
`No module named 'numpy'` (567), `'pandas'` (548), `'matplotlib'` (31), `'requests'` (11), `'plotly'` (10), `'scipy'` (9), plus
pydantic, sqlalchemy, statsmodels.

- `siteDaily.test.ts`: 1,184 of 4,939 failed (lesson examples/guided/independent tasks that import pandas/numpy).
- `siteVisualInterview.test.ts`: 3 of 46 (pd-topn-group, pd-merge-check, pd-clean-order).
- `sitePyContentLibrary.test.ts`: 1 of 9 ("reference solution passes visible + hidden tests": 12 numpy problems).

Fix for every stage-2 agent: run vitest with
`DAILY_PYTHON=/Users/subramanyaacharya/Downloads/project/sql-practice-platform/.venv-daily/bin/python` (the main checkout's venv),
or create `.venv-daily` at the worktree root. With that set, the 3 files pass (table above).

**Bundle budget for the library:** CSS headroom (3.7 KB gzip) is the tight one. Library styles must live in the lazy route chunk,
not in `site.css`/global CSS. JS headroom (22.7 KB) must not be spent on the entry: the library registry, search index and PDF code
must be dynamic imports.

## 2. PDF audit

### 2.1 Stack (shared by both features)

- Library: **pdfmake 0.2.23** (`pdfmake/build/pdfmake`, PDFKit inside; SVG via svg-to-pdfkit). Types `@types/pdfmake` 0.2.12.
- Read-back in tests: **pdfjs-dist 4.10.38** (`pdfjs-dist/legacy/build/pdf.mjs`) in Node. `@resvg/resvg-js` is a dev dep (SVG raster).
- **ZIP: `fflate` 0.8.2 is already a runtime dependency** and already used for ZIP export (`buildNotesZip`). No new dependency needed.
- Fonts: DejaVu Sans / Sans Mono, embedded as TTF subsets. "Core" subsets in `src/site/lib/notes/fonts/*.core.ttf`, full fonts from
  `dejavu-fonts-ttf` only when the text has a glyph outside the core ranges (`fonts.ts` `analyse` walks the doc definition and SVG
  `<text>`; `sanitize` maps emoji to DejaVu glyphs). Visual Notes adds the handwriting face **Kalam** (`src/site/lib/vnotes/fonts`)
  as logical family "VN Hand"; "VN Text"/"VN Mono" map to DejaVu. Font files are fetched by URL (`?url` imports, content-hashed),
  cached in the Cache API (`df-pdf-fonts-v1`) and in memory, base64'd into pdfmake's VFS. Only variants actually used are loaded.
- Both run in a **module Web Worker** (`new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" })`), lazily
  created, reused, request ids matched. Visual Notes supports `AbortSignal` (terminates the worker; next call starts a fresh one).
- Output is PDF 1.3, A4 portrait (landscape pages for wide diagrams), untagged (no PDF/UA structure), **no bookmarks/outlines**
  (`/Outlines` absent; pdfmake 0.2 has none). Clickable contents via pdfmake `toc` on the cover. Metadata `info.title/creator/producer` set.
- Text is real text in embedded fonts: **selectable and searchable** (verified with pdf.js and `pdftotext`). Caveat: Visual Notes
  letter-spaced kickers extract as `S Q L P R O B L E M`, so in-PDF search for those labels fails (cosmetic).

### 2.2 /study-notes ("Visual Learning Notes", `src/site/lib/notes/`)

- `generate.ts`: browser side. `collectItems` loads each selected SQL question/Python exercise, really runs it (PGlite `runQuery`,
  Pyodide `runPython`/`runPythonTask`), builds query graphs (`buildGraphs`) and tutor steps, outlines Python via AST (`pyOutline.ts`),
  reports progress per item (`onStep`). `renderPdf` posts `{items, options, generatedAt}` to the worker.
- `content.ts`: what goes in a note (`sqlNote`, `pyNote`, `defaultOptions`, include flags). `pdf.ts` `buildDocDefinition`: cover,
  optional contents (multi-item), per-problem sections. Pure, no DOM.
- `layout.ts`: page frame A4, margins 40/52/40/46 pt, header "DataForge · Visual Learning Notes" + title, footer generated date +
  **`page / pages`** (skipped on cover). `keepRules`: headings never end a page; problem titles start a page unless it is < 60% used.
  Tables repeat header rows, rows never split.
- Code: `highlight.ts` tokens to colored runs, monospace table with line numbers, wrapped at column width, split into page-sized
  chunks at logical boundaries with "continued from / continues on" markers (`wrapCode`, `chunkCode`, `code`).
- Diagrams: `svg.ts` draws schema/ER, query flow, Python outline and pipeline as **vector SVG strings**; too-tall flows split into
  numbered parts with an overview, wide (≥ 3 per layer) flows go to landscape pages. `figure` scales only as last resort and records
  it in `oversized` (tests assert it stays empty).
- Page count: the worker wraps `footer` to capture the total, returned as `pages`.
- Download: `StudyNotesPage.tsx` `download()` creates an object URL + `<a download>` click. Max 60 items per PDF. Saved PDFs: IndexedDB
  (`dataforge-notes`) when anonymous, Supabase `study_notes` table + private `study-notes` bucket when signed in (`library.ts`).
- Prerequisite: the picker lists solved items only (needs progress), which makes an e2e of this page heavy.

### 2.3 Visual Notes PDF (`src/site/lib/vnotes/pdf/`)

- `doc.ts` `buildDocDefinition(notes, opts)`: pure, returns `{def, report}`. A4, margins 48/64/48/56, running header, footer
  **"Page X of Y"**. Collection: cover + contents, each note on a new page. Spoilers only with `includeSpoilers` (else a one-line
  note); Python reference solutions redacted unless revealed (`PY_REDACTED`). `MAX_NOTES_PER_PDF = 40`.
- Diagrams: `renderDiagram(target "pdf")` vector SVG (flow, mindmap, ER, table, dataframe, array, transform, trace, doodle). Fit to
  width, never upscaled; moved whole if no room; own page if scale ≥ `MIN_DIAGRAM_SCALE` 0.6, else split into bands "part i of n";
  very wide ones re-rendered on landscape pages. `sketch.ts` draws hand-drawn badges/underlines (seeded, deterministic).
- Code: reuses `notes/highlight` + `notes/layout.chunkCode`; pre-wrapped with a ↪ mark, never clipped.
- `render.ts` `renderToBuffer`: font plan, capture page total, `getBuffer`. `pdf.worker.ts` posts bytes (transferable).
- `index.ts`: `renderNotePdf` (worker + abort), `downloadNote`, `downloadDatasetCollection`, `downloadTopicCollection`,
  **`buildStudyBook`** (one PDF, or numbered parts of ≤ 40 notes; progress phases `load`/`render`; missing notes listed, never
  counted) and **`buildNotesZip`** (one PDF per note, streaming fflate `Zip` with stored entries, `CONTENTS.txt` index listing pages
  and the notes that could not be loaded; progress per note then `zip`). `saveBlob` = object URL + `<a download>`, URL revoked later.
  `recordDownloads` stores ids in `localStorage` `sqlp.vnotes.downloads.v1`. `diagramExport.ts`: per-diagram SVG and PNG (2× canvas).
- UI: `components/vnotes/export/index.tsx` (download menu), `StudyBook.tsx` (multi-select, preview, Save PDF/ZIP, cancel).

**Reuse verdict for the library:** `buildStudyBook`/`buildNotesZip` already implement "combined PDF + ZIP with progress and no
silent skips" (missing list + `CONTENTS.txt`). The library should adapt the Visual Notes pipeline (or generalise it), not write a
third PDF stack.

### 2.4 Sample PDFs generated (Node harness, same code paths as the workers)

Harness `gen/gen.ts` (run with `npx vite-node`, `fetch` shimmed to `public/`): study-notes path = `buildDocDefinition` +
`src/test/pdfLayout.render`; Visual Notes path = `doc.buildDocDefinition` + `render.renderToBuffer` with disk fonts; book/ZIP =
the real `buildStudyBook`/`buildNotesZip` with the renderer swapped (as the unit tests do).

| Output | Pages | Bytes | Text chars (pdf.js) | Time |
|---|---|---|---|---|
| Study notes, Q25 (SQL, all sections, core fonts) | 4 | 51,745 | 6,291 | 1.2 s |
| Visual Notes fixture (every block type) | 6 | 63,280 | 2,920 | 0.25 s |
| Visual Notes `dataset:northwind` (real) | 25 | 346,737 | 28,241 | 0.9 s |
| Study book, 3 dataset notes | 68 | 468,176 | 72,589 | 2.5 s |
| ZIP, 3 notes + 1 bogus id | 3 PDFs + CONTENTS.txt | 545,879 | n/a | 1.5 s |

ZIP reported `missing: [{id: "sql:does-not-exist", reason: "no such note"}]`; progress `render:0/4 … render:3/4, zip:4/4`. The
registry holds 338 Visual Notes (sql 150, python 170, dataset 13, subject 5). All PDFs open in `pdfinfo` (A4, titled).

### 2.5 Existing PDF tests

Unit (vitest, `@vitest-environment node`, real pdfmake + production fonts):
- `src/test/siteNotes.test.ts` (7): SVG builders, highlight, doc definition, renders via `createPdf().getBuffer` and checks `%PDF`.
- `src/test/notesLayout.test.ts` (10): renders real notes (short/long/wide/nested SQL, long Python) and reads back with pdf.js
  (`src/test/pdfLayout.ts` `inspect`): text outside page or margins, overlaps, blank and near-empty pages, missing code lines and
  section titles, `oversized` empty, page caps (e.g. Q25 ≤ 5 pages). Uses system Python for the AST outline when present.
- `src/test/siteNotesQuality.test.ts` (7): font tiers, `sanitize`, flow splitting, Python data-flow recognition.
- `src/test/vnotesPdf.test.ts` (14): Visual Notes PDFs rendered and read with pdf.js (`vnotesPdfSupport.ts`): page text, headings
  never end a page, diagram scale ≥ 0.6, splits/landscape, spoilers hidden, Python redaction, hand-font coverage, real notes.
- `src/test/vnotesPdfExport.test.tsx` (16): SVG export, collections, `partsOf`, `buildStudyBook` parts, `buildNotesZip` unzipped
  with `fflate.unzipSync` (entries, `CONTENTS.txt`, missing), downloads record, download menu UI.

E2E (`e2e/visual-notes.spec.ts`, desktop only): "downloads: PDF, dataset and topic collections, diagram SVG and PNG" and "study book
from the hub: multi-select, preview, ZIP, parts and cancel". They validate magic bytes only (`%PDF-`, `PK`), result text
("Ready: 3 of 3 PDFs") and the downloads record. **Gap:** no e2e generates a /study-notes PDF (the spec only checks the nav link),
and e2e never counts pages or parses the PDF.

## 3. Existing e2e coverage relevant to the library

Playwright 1.49, `playwright.config.ts`: projects `desktop` (1440×900) and `mobile` (390×844, touch), `channel: "chrome"`,
`workers: 1`, `retries: 1`, timeout 90 s. Firefox/WebKit opt-in via `E2E_ENGINES`. `e2e/fixtures.ts` waits for
`html[data-hydrated]` after `goto`/`reload` and pre-dismisses onboarding. Service workers are blocked **per spec** only
(`test.use({ serviceWorkers: "block" })` in phase6-*); new library specs should add it.

| Area | Spec(s) (tests) |
|---|---|
| Visual Notes hub, search, filters, favourites, recently viewed, player, reduced motion, spoilers, downloads, study book/ZIP, nav, overflow 390/768/1440 | `visual-notes.spec.ts` (12 + per-note loop) |
| /study-notes, /notes, /shortcuts, /mindmaps (link presence only) | `visual-notes.spec.ts` "lab dataset notes…" |
| Learn hub, topic library search ("Search topics"), filters in URL, paths, topics, links to /notes /patterns /mindmaps /concepts /cheatsheet /flashcards | `learn-hub.spec.ts` (18), `learn-hub-release.spec.ts` (8: console errors, no sideways scroll, titles, back/forward, breadcrumbs) |
| Site search (Ctrl+K combobox "Search the site") | `ux-redesign.spec.ts` "search (Ctrl+K) finds a tool, a lesson and a Python exercise"; help search in `help.spec.ts` |
| Nav, skip link, focus ring, landmarks | `a11y-basics.spec.ts` (3), `visual-notes.spec.ts` "nav", `smoke.spec.ts` (17) |
| Daily | `daily.spec.ts` (5), `daily-daywise.spec.ts` (13), `daily-study.spec.ts`, `daily-workspace.spec.ts`, `lesson-workspace.spec.ts` |
| Theme Studio / Motion Studio | `theme-studio.spec.ts` (14), `motion-studio.spec.ts` (13), `motion.spec.ts` (8, reduced motion) |
| axe | `a11y-axe.spec.ts`: `@axe-core/playwright` 4.10.2, tags wcag2a/aa, 21a/aa, 22aa; fails on serious/critical; excludes `.monaco-editor`, `[data-vn-sketch]`; `AXE_REPORT_DIR` writes JSON. 12 pages (incl. /visual-notes); **not** /concepts, /notes, /mindmaps, /shortcuts, /learn. Also `sqlviz-a11y.spec.ts` |
| Not covered at all | /concepts and /concepts/:slug, /shortcuts/:slug, /mindmaps/:slug pages, /patterns, /cheatsheet content |

Other QA tooling: `scripts/qa/sweep.mjs` (all prerendered routes: status, console errors, failed requests, horizontal overflow,
desktop/tablet/mobile, themes, reduced), `scripts/qa/a11y.mjs`, `contrast.mjs`, `reduced-motion.mjs`, `perf.mjs`.

Run against a local build:
```
cd frontend && npm run build:site                      # without VITE_SUPABASE_* Sign in is hidden (expected)
node scripts/serve-dist.mjs dist-site --port 4174 &    # Cloudflare-like: real 404s, _redirects, _headers/CSP
E2E_BASE_URL=http://localhost:4174 npx playwright test e2e/visual-notes.spec.ts e2e/a11y-axe.spec.ts --project=desktop
node scripts/qa/sweep.mjs --dist dist-site --viewport mobile
```
`prod-smoke.spec.ts` sign-in fails locally (no Supabase env): ignore it locally.

**Sanity run on this baseline build** (serve-dist :4174, desktop, logs `e2e-vnotes.log`, `e2e-axe.log`):
- `visual-notes.spec.ts` hub + downloads + study book: **3 passed** (1.3 min).
- `a11y-axe.spec.ts` (12 pages) + `learn-hub-release.spec.ts`: **19 passed, 1 skipped** (phone-only overflow test skipped on desktop).
- Downloaded files (`e2e-out/`), page counts by `pdfinfo`: single SQL note 8 pp / 100 KB; dataset note 25 pp / 360 KB; topic
  collection 31 pp / 276 KB; Northwind dataset + problems = 4 parts of ≤ 40 notes: 277 + 252 + 245 + 171 pp (2.25 / 1.88 / 1.69 /
  1.23 MB); study book of 3 notes 68 pp / 668 KB; ZIP of the same 3 notes 742 KB. Large collections already split into parts.

## 4. QA plan for the Visual Knowledge Library

### 4.1 Unit (vitest, node env, run in CI)
`src/test/library*.test.ts`, all pure over the registry module:
1. Registry integrity: every entry id unique (globally, not just per kind); stable id format; no two entries with the same
   kind + slug or the same canonical title + subject (duplicates across kinds flagged unless declared aliases).
2. Graph: every `related` and `prerequisite` id resolves; no self-links; prerequisite graph acyclic; no orphan concept (≥ 1 inbound
   or listed in a subject).
3. Sources: every `source.href` maps to a route in the prerender path list (`routes.tsx` `paths`) or to a file in `dist-site`
   after build (second check in `check-prerender` or a post-build script); anchors exist where given.
4. Concept notes: required sections present and non-empty (e.g. definition, why it matters, example, pitfalls, related), code blocks
   parse (SQL via `libpg-query`/pgsql-ast-parser, Python via `ast` when Python is available), no TODO/lorem.
5. Search: index contains every entry; ranking fixtures (exact title > alias > body); filters compose (subject AND kind AND level);
   empty and no-result queries.
6. Recently viewed: capped length, dedupe, survives bad `localStorage` JSON, private-mode failure is silent.
7. PDF: doc definitions for one concept, a subject and a mixed set rendered and read back with `pdfLayout.inspect` (no clipping,
   overlaps, blank pages, `oversized` empty, required headings present, `Page X of Y`); ZIP via `fflate.unzipSync`: one file per
   requested entry + `CONTENTS.txt`, missing entries listed, count = requested − missing, progress monotonic and ends at total.
8. Contextual links: each SQL question / Python exercise topic that maps to a concept resolves to an existing entry.

### 4.2 E2E (Playwright, `e2e/library.spec.ts`, desktop + mobile, `serviceWorkers: "block"`)
1. Hub: loads, counts match the registry, no console/hydration errors, title specific.
2. Subject page and concept page: headings, breadcrumbs, related/prerequisite links navigate, direct link and refresh work, back/forward.
3. Search: type **immediately after client-side navigation** (no wait) and after hard load; results update; Enter opens; no lost
   keystrokes; Ctrl+K site search also finds library entries.
4. Filters combined (subject + kind + level + query) reflected in the URL, survive refresh and back/forward, clear-all works.
5. Recently viewed: visiting 3 concepts lists them most-recent-first on the hub; capped.
6. Contextual entry: from `/questions/q01-product-revenue` and `/practice/python/cart-line-total` a concept link opens the right
   library page.
7. PDF single, combined (study book) and ZIP: wait for `download`, save, then parse in Node with pdf.js: page count > 0, title
   text present, `Page 1 of N`; ZIP unzipped: N PDFs + CONTENTS.txt; progress text reaches total; a forced-missing entry is reported
   in the UI and in CONTENTS.txt (no silent skip); cancel leaves no download.
8. Keyboard: tab order through filters, results, cards; Enter/Space activate; Escape closes menus; focus visible; skip link.
9. axe: add hub, one subject, one concept, search results state, export dialog open to `a11y-axe.spec.ts` PAGES (or a library
   loop with the same AxeBuilder config).
10. Layout: no horizontal overflow (`scrollWidth - clientWidth ≤ 1`) at **390, 820, 1440** on hub, subject, concept, search.
11. Reduced motion (`emulateMedia({ reducedMotion: "reduce" })` and the Motion Studio reduced profile): no running animations,
    content fully visible.
12. Dark theme (`localStorage sqlp.theme = "dark"`, not `emulateMedia` colorScheme): renders, axe contrast clean.

### 4.3 Regression list (must stay green; spot-check on the stage-2 build)
Routes: `/`, `/learn` (+ `/learn/topic/left-join`, `/learn/path/sql-developer`), `/notes`, `/notes/:slug`, `/concepts`,
`/concepts/:slug`, `/patterns`, `/mindmaps`, `/mindmaps/:slug`, `/shortcuts`, `/shortcuts/:slug`, `/cheatsheet`, `/flashcards`,
`/visual-notes` (+ dataset/sql/python notes), `/study-notes`, `/daily`, `/daily/day/1`, `/questions/q01-product-revenue`,
`/practice/python/cart-line-total`, `/workspace`, `/settings/theme`, `/settings/motion`, `/dashboard`, `/progress`, 404 page.
Specs: `visual-notes`, `learn-hub`, `learn-hub-release`, `a11y-axe`, `a11y-basics`, `ux-redesign` (Ctrl+K), `smoke`, `daily`,
`theme-studio`, `motion`. Plus `scripts/qa/sweep.mjs` at desktop/tablet/mobile over all prerendered routes.

### 4.4 Gates and budgets
- All CI gates of `.github/workflows/deploy.yml` green, with the 3 Python-env failures cleared via `DAILY_PYTHON`.
- Entry JS ≤ 285,000 B gzip and CSS ≤ 47,000 B gzip; target: **library adds ≤ 2 KB JS and ≤ 0.5 KB CSS to the entry** (link +
  route stub only). Record the new numbers against 262,265 / 43,291.
- Prerendered page count goes from 1,563 by exactly the number of new library pages; `check:prerender` clean.
- `check:content-registry` updated if the library adds counted content.
