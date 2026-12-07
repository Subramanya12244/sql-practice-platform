# Agent D, stage 2 log: Visual Notes fixes and exports

Started 2026-12-06. Worktree `sql-practice-platform-master`. This is a running log: each change lists its finding id, files, commands and results.

## Decisions

- Lab dataset note ids: `dataset:lab-<slug>`, route `/visual-notes/dataset/lab-<slug>` (D-02). Practice notes keep `dataset:<id>`.

## Changes

### D-01, D-02: lab dataset notes (done)
- New `frontend/src/site/lib/vnotes/datasets/lab.ts` (pure builder) and `labLoad.ts` (lazy loader). The source is only `content/datasets/<slug>/dataset.json`: description, context, objectives, tables, data dictionary, keys, rows, outcomes. Sections: introduction with a "Which dataset is this?" callout, mind map, context, objectives, tables, column glossary (every column), keys, ER, first 5 rows per table, analytical questions, one example section per documented outcome (SQL, parsed logical flow, verified answer rows), SQL used (shared syntax library), things to watch (nullable columns and self-references from the schema), where it is used (case studies with task titles, never their reference SQL; capstones; `py:`/`sql:` refs), source and licence.
- Generated `content/vnotes/datasets/generated/lab.json`: result column names (read from PGlite), case and capstone links, hub metadata. Drift-tested.
- `providers/datasets.ts`: keys starting with `lab-` load lazily; `list()` appends the stored lab metadata.
- Practice notes with a lab namesake (hr, sales, ecommerce, inventory): `build.ts` adds a "Which dataset is this?" callout and a related link to the lab note; `load.ts` passes the namesake from `lab.json`. `keysTable`/`relationBullets` exported for reuse.
- Hub copy for the dataset section explains practice databases vs lab datasets.
- Tests: new `src/test/vnotesLabDatasets.test.ts` (19 tests: every outcome re-run in PGlite inside a rolled-back transaction and equal to the documented answer; ER = the dataset's refs; glossary = the data dictionary; sample rows = the file's rows; cross-links both ways; no case reference SQL unless it is also a public dataset outcome; stored lab.json equals a fresh run). `vnotesDatasets.test.ts` filters lab ids in its practice-only assertions. `vnotesCoverage.test.ts` now counts lab datasets as eligible; `docs/VISUAL_NOTES_COVERAGE.md` regenerated: 338 notes, 338 complete, lab datasets 7/7.
- Commands: `VN_UPDATE=1 TZ=UTC npx vitest run src/test/vnotesLabDatasets.test.ts` (twice: the second pass picks up the stored columns), then `TZ=UTC npx vitest run src/test/vnotesLabDatasets.test.ts` → 19 passed. `VNOTES_WRITE=1 TZ=UTC npx vitest run src/test/vnotesCoverage.test.ts src/test/vnotesDatasets.test.ts` → 48 passed.

### D-03, D-09, D-10, D-11: exports (done, e2e verified)
- `lib/vnotes/pdf/index.ts`: `renderNotePdf(notes, opts, signal)` terminates the worker on abort; `loadNotes()` lists null or failing notes as `missing` with the reason and carries on; collections carry `missing` and say so in their message; `relatedProblemIds`, `topicIds`; `partsOf`; `buildStudyBook()` (parts of at most 40 notes, cover and contents per part, notes loaded per part and rendered before the next part loads; nothing saved until the user saves); `buildNotesZip()` (one PDF per note rendered in sequence, streaming fflate `Zip` + `ZipPassThrough` stored entries, `CONTENTS.txt` lists files and anything left out). Renderer injectable for tests.
- New `components/vnotes/export/StudyBook.tsx`: native `<dialog>`; format (book or ZIP), SQL solutions and ruled-paper options; progress bar per note with the phase label and elapsed time; Cancel; error with Try again; results with per-part Preview (existing `PdfViewer`, the real bytes) and Save, "Save all parts", ZIP file list and Save; missing notes listed in an alert. Downloads are recorded only on save, only for the notes in the saved file.
- `components/vnotes/export/index.tsx`: dataset and topic collections open the dialog with every id (no silent cap: parts past 40). The dataset collection appears only when the dataset note links problem notes, with the count (D-11).
- `pages/VisualNotesPages.tsx` hub: "Select notes for a study book" mode with a checkbox on every row and card, "Select all N" per topic, "Select all N shown" (honours the subject, topic, dataset and difficulty filters), a sticky bar with the count, "Build study book (PDF)", "ZIP of PDFs" and Clear.
- Tests: `vnotesPdfExport.test.tsx` +7 (missing notes, 85 ids → parts 39/39/5 with 2 missing never counted, single part naming, nothing-loaded error, Cancel, ZIP contents and CONTENTS.txt, uncapped topic ids, dataset collection hidden without related problems) → 16 passed.

### D-04, D-05: content (done)
- Verified in PGlite on `public/data/northwind.sql` first: `HAVING SUM(rev) > AVG(SUM(rev))` → "aggregate function calls cannot be nested"; `HAVING SUM(rev) > AVG(rev)` returns 70 customers = the 70 of 89 customers with more than one order line; the reference returns 30. q06 and q16 return the same 30 customers; no NULL or orphan `orders.customer_id`.
- `public/data/q/q06-…json`: `why` first paragraph, `pitfalls[0]`, `followups[0].answer` rewritten with those facts. `q16-…json`: `why` now opens with "Not correlated, despite the title" (q15 and q17 already say so). `q51`, `q52`: "MySQL, including 8.x". Titles of q15–q17 unchanged (they are also in `index.json`, not mine; owner question). Only the edited strings changed (word diff checked).
- `public/data/datasets/index.json` and `scripts/build_datasets.py`: HR "Salaries are multiples of 500, most of them whole thousands: many ties within departments" (PGlite: 200/200 multiples of 500, 190 of 1,000); Sales "order_items.unit_price equals the product's list price on every line; discounts are stored separately in order_items.discount" (0 of 1,579 lines differ, 795 discounted).
- New `src/test/vnotesContentFixes.test.ts` re-checks each claim in PGlite and bans the old phrases → 9 passed. `vnotesProblemsSql.test.ts` → 13 passed (no metadata drift).

### D-07 (decision D7, A-07, A-15): titles and cross-links (done)
- New `components/vnotes/StudyMaterialsLinks.tsx`: one "More study materials" line (Visual Notes, Theory notes, Shortcuts & cheat sheets, Mind maps, My solved-problem PDFs; the current page is left out).
- `/study-notes`: Seo title and H1 "My solved-problem PDFs"; the intro points to Visual Notes for the drawn notes, study books and ZIPs; links line.
- `/visual-notes`: H1 "Visual Notes"; Seo title "Visual Notes: SQL, Python, Pandas, NumPy and data engineering sketchnotes" (A-15); links line.
- `/shortcuts`: links line (my file, links only).

### A-08: Python subject summary (done)
- `lib/vnotes/subjects/build.ts`: "130 of the 170 Python exercises (the rest are under Pandas, NumPy and Data engineering) with visual notes, in 5 categories, …" (counts computed, not typed). `VN_UPDATE=1 TZ=UTC npx vitest run src/test/vnotesSubjects.test.ts` then without VN_UPDATE → 6 passed; `subject-meta.json` regenerated. `npm run content:registry` → registry.json byte-identical (still 338).

### D-06: "Reading the result" (done, SQL)
- `lib/vnotes/problems/sqlNote.ts` `readingTheResult()`: a callout in the Expected output section built only from the real result (row count, columns, "first K shown"), the order the checker enforces (`sortRequired`/`orderBy`, the same flags `workspace/sources/sql.ts` passes as `orderMatters`) and NULLs in the real first rows. Counts are scoped to "the practice data" because the northwind submit check adds hidden rows. No section added, so sql-meta.json is unchanged.
- Tests: `vnotesProblemsSql.test.ts` +3 → 16 passed. Not done: Python "Common mistakes" (no verified source beyond what is shown; left as is per the finding); flow-node labels stay clipped (the full text is in the Step-by-step section).

### D-08: Motion Studio "minimal" (done)
- `components/vnotes/Player.tsx`: reads `cfg.prefs.profile` (no motion-studio keys added); "minimal" ⇒ no autoplay, Play still works. Test in `vnotesPages.test.tsx`.

### D-12: viewer polish (done; paper default is an owner decision)
- `Player.tsx`: while not playing (idle, show everything, done, reduced), a rAF-throttled scroll listener sets the section to the last one whose top passed under the stuck Player bar (end of page ⇒ last section); the TOC follows via `onSectionChange`; in idle, Play starts from there. `styles/vnotes-motion.css`: `[data-vn-section] { scroll-margin-top: 8.5rem }` (10rem under 640 px).
- Test in `vnotesPages.test.tsx` → 18 passed.

### E2E and export measurements (private build)
- `DF_DIST=dist-site-mD npm run build:site` → exit 0, 1563 pages prerendered (lab notes included); served with `node scripts/serve-dist.mjs dist-site-mD --port 5741`. System Chrome (`channel: "chrome"`, the Playwright Chromium download is not installed), fresh profile, service workers blocked.
- Measured (main-thread JS heap via `performance.memory`; the PDF worker's heap is not included):
  - Book, 3 notes: 68 pages, 653 KB, 2.3 s; preview canvas rendered; contents page numbers 2/27/49 match the notes' lengths (25 + 22). Heap 11 → 13 MB.
  - ZIP, 5 notes: 1.0 MB, 5 PDFs + CONTENTS.txt; page counts in CONTENTS.txt (25/22/20/22/19) equal `pdfinfo`. 2.9 s. Heap 20 → 24 MB.
  - Book, all 338 notes: 9 parts (449/261/249/225/149/142/147/138/61 pages = 1821, as the status line says), 12.7 MB total, 131.5 s, 338 of 338 notes, no missing. Heap 32 → 63 MB peak.
  - Cancel during part 1 of 9 → "Cancelled. Nothing was saved.", Build available again.
  - Minimal profile live: `data-df-profile="minimal"`, no `data-vn-playing`, "Ready to play"; after scrolling the counter read "Section 7 of 15".
- `e2e/visual-notes.spec.ts`: count 331 → 338; collection downloads go through the dialog (dataset collection: 151 of 151 notes in 4 parts, all saved); new tests "study book from the hub: multi-select, preview, ZIP, parts and cancel", "lab dataset notes: … cross-linked …" (incl. `/datasets/hr` link, `/study-notes` H1, links line on 5 pages) and "Motion Studio minimal: no autoplay; idle scrolling moves the section counter".
  - `E2E_BASE_URL=http://127.0.0.1:5741 npx playwright test e2e/visual-notes.spec.ts --project=desktop --retries=0 --grep "…5 tests…"` → 5 passed (1.4m); `--grep-invert` the same → 12 passed (42.7s). Mobile project not run.
- Cleaned: server stopped, `dist-site-mD` and `.tmp-mD-export.mjs` deleted. Evidence: `/private/tmp/claude-501/s/043377805808/scratchpad/mD/e2e/` (PDFs, ZIP, e2e.json).

### Final checks
- `cd frontend && npx tsc --noEmit -p tsconfig.json` → no output (pass).
- `npx eslint <25 changed src files>` → no problems (e2e/ is ignored by the eslint config).
- `TZ=UTC npx vitest run` on 15 vnotes files (Pages, Integration, Pdf, Subjects, ProblemsSql, ProblemsSqlResults, Playback, LabDatasets, PdfExport, ContentFixes, Coverage, Datasets, Blocks, ProblemsPython, ProblemsPydata) → 15 files passed, 191 passed, 1 skipped.

## Guest edits

Each is one contiguous block, re-read just before editing; no imports added.
- A's `pages/NotesPages.tsx`: one `<p data-testid="study-materials">` line of `Link`s after the PageHeader.
- A's `pages/MindMapPages.tsx`: the same line after the PageHeader.
- E's `pages/DatasetDetailPage.tsx`: one line after `DatasetHead`, shown when the dataset exists: "Study it visually: Visual Notes for this dataset" → `/visual-notes/dataset/lab-<slug>` (plain `<a>`; the file has no `Link` import).

## Owner actions

- The sibling `northwind-sql-practice` repo (question source) needs the same q06/q15/q16/q17/q51/q52 text fixes (D-04).
- q15–q17 titles say "correlated subquery" but the queries are not correlated; titles live in `index.json` (not D's). Rename or keep?
- Make ruled paper the default (D-12)? Plain stays the default until decided.
- `pages/LearnPages.tsx:356` (not D's) still labels the `/study-notes` link "Visual study notes"; per D7 it should read "My solved-problem PDFs".

## Left to do

- Python "Common mistakes" depth (D-06) and full flow-node labels: left as is (no verified source; full text already in Step-by-step).
- Mobile e2e project not run for the new tests; Firefox/WebKit not run.
- D-13 is F's.
