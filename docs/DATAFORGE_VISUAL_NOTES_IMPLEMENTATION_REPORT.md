# DataForge Visual Notes — implementation report

Date: 2026-12-06. Worktree `sql-practice-platform-visual-notes`, branch `feature/visual-notes`, base `origin/main` 7985e75.
**Status: built and tested locally. Not committed, not pushed, not merged, not deployed.** Each of those waits for owner approval.

Supporting documents:

| Document | What it holds |
|---|---|
| `docs/roadmap/VISUAL_NOTES_CONTRACT.md` | Shared schema, ownership, rules, agent task IDs |
| `docs/roadmap/VISUAL_NOTES_{A..F}_NOTES.md` | Per-agent decisions, commands and results |
| `docs/VISUAL_NOTES_COVERAGE.md` | Coverage report, generated from the real registry and checked by a test |
| `docs/visual-notes/screenshots/`, `docs/visual-notes/samples/` | Screenshots and sample PDFs |

The owner brief mentions an "uploaded reference image". None was attached, so the design follows the written description only.

---

## 1. What a learner gets

- **`/visual-notes` hub:** dataset, subject and problem notes in one place, with search, filters (subject, topic, dataset, difficulty), recently viewed, favourites and a "downloaded" marker.
- **A note page for every dataset and every problem** (331 notes; section 4). Each note is a hand-drawn study sheet:
  - **Paper:** white notebook paper by default, plus ruled, dotted and grid.
  - **Lettering:** handwritten headings and margin notes. Body text stays in the readable site font and code in a monospace font.
  - **Diagrams:** hand-drawn ER diagrams, flowcharts, mind maps, tables, DataFrames, NumPy arrays, before→after transforms and Python execution traces.
  - **Annotations:** colour-coded callouts, line notes on code, numbered steps and small doodles.
- **Animation tied to the content:**
  - headings are written left to right;
  - strokes, arrows and connectors draw themselves;
  - mind-map branches grow;
  - highlights sweep across;
  - callouts pop in and steps reveal in order, section by section.
  - Controls: Play, Pause, Replay, Previous/Next section, Speed (0.5–2×), Show everything, Autoplay.
- **PDF download:**
  - per note, per dataset collection (with or without its problems) and per topic collection;
  - every diagram can also be saved as SVG or PNG.
- **Entry points from existing pages:**
  - question page, Python exercise page and its completion banner;
  - Playground (built-in datasets) and the Schema page;
  - Learn topic and lesson pages;
  - Mistake notebook rows;
  - main navigation.

Screenshots (real notes, built site):
- Hub: `docs/visual-notes/screenshots/f-hub-1440.png`, `f-hub-390.png`.
- Northwind dataset note: `f-northwind-1440.png`, `f-northwind-1440-playing.png`, `f-northwind-390.png`.
- Northwind ER diagram: `f-northwind-relationships-1280.png`.
- Owner example problem (customers above average revenue): `f-q06-1440.png`, `f-q06-390.png`.
- Pandas before→after: `f-pandas-groupby-visual-1440.png`.
- PDF pages: `f-pdf-q06-page1.png`, `f-pdf-q06-page2.png`, `f-pdf-northwind-page1.png`, `f-pdf-northwind-page2.png`.
- Sample PDF: `docs/visual-notes/samples/e-q06-customers-above-average-revenue.pdf`.

## 2. Design architecture

- **Colour meaning** (`lib/vnotes/ink.ts`) is fixed everywhere:

  | Colour | Meaning | Non-colour cue |
  |---|---|---|
  | graphite | main writing | — |
  | blue | definitions and concepts | "DEFINITION" label, ≡ glyph |
  | green | results and takeaways | "KEY POINT" label, ✓ glyph |
  | orange | warnings and mistakes | "WATCH OUT" label, dashed border |
  | purple | advanced | "ADVANCED" label, dotted border |
  | yellow | highlighter | fill only |

  The cues keep the meaning in a grayscale print.
- **Handwriting font:** Kalam (SIL OFL), self-hosted. The web uses Latin woff2 subsets (14 KB + 13.5 KB); the PDF uses TTF subsets. Sources, hashes and licence are in A's notes.
- **Sketch primitives** (`lib/vnotes/sketch/`): seeded, deterministic hand-drawn lines, curves, arrows, boxes, ellipses, cylinders, underlines, highlighter strokes, brackets, check/cross and number badges. The same note always looks the same. Roughness 0 gives clean geometry.
- **Diagram renderer** (`lib/vnotes/diagrams/`):
  - one pure function, `renderDiagram(block, opts) → SVG string`;
  - covers 9 diagram types and is used for the web page, the PDF and SVG/PNG export;
  - text is escaped and wrapped, nothing is clipped, and every SVG carries `role="img"` and a title.
- **Blocks and paper** (`components/vnotes/blocks/`, `Paper.tsx`, `styles/vnotes.css`):
  - React views for all 18 block types;
  - margin notes sit in a side gutter on desktop and inline on phones;
  - the paper stays light in the dark theme.

## 3. Content architecture

- **Notes are structured data, never screenshots** (`lib/vnotes/types.ts`). A `VisualNote` has:
  - its source (dataset ID, problem ID, slug, topic, path, related exercises);
  - sections made of typed blocks;
  - related links;
  - an honest `validation` field (status, checks actually run, missing parts).
- **Providers** (`lib/vnotes/providers/`) build the notes; one registry lists and loads them:
  - **Datasets:** authored content per dataset (`content/vnotes/datasets/<id>.ts`) plus generated, test-verified data (row counts, parsed schema, sample rows, query results).
    - A dataset added later with only `<id>.sql` and an `index.json` entry still gets a schema/ER/glossary note, marked `partial`.
    - The build passes the dataset SQL in (`configureDatasetNotes`), so the fallback does not depend on the working folder.
  - **SQL problems (150):** built from each question's authored, already-verified fields, plus:
    - the real schema;
    - the logical query flow from the existing AST parser;
    - real first result rows, precomputed by running every reference query in PGlite;
    - a concept and syntax library: 67 PostgreSQL definitions and 43 syntax patterns, each pattern run in PGlite.
    - 9 questions the parser cannot flow get hand-written logical flows; a test checks that every identifier in them is real.
  - **Python problems (170):** built from the exercise markdown plus subject-specific visuals.
    - Python: control flow and execution traces, recorded by running the real solution in CPython.
    - Pandas: DataFrame before→after.
    - NumPy: array shape and broadcasting.
    - Pandas/NumPy outputs were produced by running the reference solutions in CPython 3.14.6 with pandas 2.3.3 and numpy 2.5.5.
  - **Subjects (5):** mind maps of real topics with counts computed from the catalogue, a learning order, and links to problem notes.
- **Spoilers:**
  - SQL reference solutions open only after Reveal, or when the question is already solved (same rule as the question page).
  - Python reference solutions are never in the prerendered HTML (existing rule PY-015). They load in the browser only after Reveal or a pass, and only then go into the PDF.
- **Light hub:** the hub reads precomputed note metadata. Before this change, the hub's list loaded about 178 KB of dataset content and about 677 KB of exercise markdown; it no longer loads either.
- **Persistence:** reuses what exists. No new storage system, no new service, no new paid infrastructure.
  - Favourites use the existing synced progress bookmarks (`vn:<id>`). The Learn hub "saved" count excludes them.
  - Recently viewed, downloads and viewer preferences are local-only.

## 4. Coverage

From `docs/VISUAL_NOTES_COVERAGE.md`, regenerated and checked by `vnotesCoverage.test.ts` against every eligible item:

| Kind | Eligible | Notes | Complete | Sections | Diagrams |
|---|---|---|---|---|---|
| Datasets | 6 | 6 | 6 | 121 | 153 |
| SQL problems | 150 | 150 | 150 | 2,218 | 902 |
| Python problems | 130 | 130 | 130 | 1,040 | 369 |
| Data engineering problems | 24 | 24 | 24 | 192 | 64 |
| Pandas problems | 12 | 12 | 12 | 108 | 39 |
| NumPy problems | 4 | 4 | 4 | 36 | 16 |
| Subject notes | 5 | 5 | 5 | 30 | 10 |
| **Total** | **331** | **331** | **331** | **3,745** | **1,553** |

- 0 partial and 0 needs-review.
- No note has a missing section, and no note lacks a diagram.
- Diagrams by type: table 519, flow 330, doodle 326, mind map 181, ER 180, transform 17.
- "Complete" means the required sections exist and the automated checks passed. It does not mean every sentence was reviewed by a person: a spot check covered about 40 notes (section 9).
- **Not covered:**
  - Phase 6 datasets (unmerged, in another worktree; they plug into the same provider once merged);
  - Projects Lab tasks (no notes);
  - custom/user datasets;
  - Daily lessons and theory notes.

## 5. Animation

- **How playback works:**
  - The renderer marks every drawable element (`data-vn-anim` with stroke/text/pop/mark/fade, plus `data-vn-step`).
  - The Player (`lib/vnotes/playback.ts`, `components/vnotes/Player.tsx`) builds a per-section timeline and reveals elements in order.
  - It uses CSS on compositor-friendly properties only (stroke-dashoffset, clip-path, transform, opacity). There is no WebGL and no new animation library.
- **Base timings at 1×:**
  - text: 180 ms + 16 ms per character, clamped to 240–1200 ms;
  - strokes: 280–950 ms, by length;
  - pop: 340 ms; mark: 520 ms;
  - each element starts at 70% of the previous one;
  - each section is capped at 12 s.
  - Duration = base × Motion Studio speed scale ÷ the local 0.5/1/1.5/2 speed.
- **Reduced motion** (OS setting, Motion Studio "Reduced" profile, or low-end device):
  - the complete note shows immediately;
  - Play/Replay/Speed are disabled, with the reason and a link to `/settings/motion`.
- **Robustness:**
  - Without JavaScript, the note is complete.
  - A note opened directly waits for Play, so the prerendered sheet is not blanked. A note opened from an in-app link autoplays.
  - Hiding the tab pauses, and leaving the page clears timers.
  - Scrolling ahead jumps playback forward, so no blank paper is shown.

## 6. Export

- **PDF engine:**
  - pdfmake in a module worker, reusing the existing `/study-notes` font pipeline (which is untouched);
  - A4, running header, "Page X of Y" footer, title block per note, contents page for collections;
  - handwritten section headings;
  - real selectable text, not a screenshot.
- **Code:** wraps with a ↪ continuation mark; long tokens are hard-wrapped.
- **Diagrams:** embedded as vectors.
  - A diagram that would shrink below 60% of its size goes on a landscape page.
  - A diagram taller than a page gets its own page, or is split into labelled parts.
  - A section heading never ends a page.
- **Print:** no page background fill, so it prints cleanly in grayscale.
- **Solutions:** included only when revealed; otherwise one line says the solution is hidden.
- **Collections:** capped at 40 notes per PDF, with a clear message.
- **Diagram files:** SVG (standalone, font fallbacks) and PNG (2×, handwriting font embedded).
- **GIF: not offered.** It would need frame capture plus an encoder the project lacks, and the 256-colour palette bands the hand-drawn strokes.

## 7. Performance

Measured by Agent F, 2026-12-05/06. Conditions: on battery with Low Power Mode on, which caps Chrome at 30 frames/s, so 33.3 ms is the floor.

| Metric | Result |
|---|---|
| Entry JS (gzip) | 1,128,569 → 1,130,545 B (**+1,976 B**) |
| Entry CSS (gzip) | 35,404 → 38,394 B (**+2,990 B**, the notes stylesheet) |
| Entry JS + CSS | +4,966 B: **misses the +3 KB target I set in the contract** (JS alone meets it; see decision 2) |
| Hub HTML, 331 cards | 250 KB raw / 47 KB gzip |
| Hub → SQL note (in-app) | ≈93 KB JS gzip + 28 KB fonts + 3 KB JSON |
| Direct load of q06 note | first paint 212 ms, interactive 488 ms |
| Northwind note playing, 1440 px (1,418 animated elements) | frames p50 33.3 ms / p95 33.4 ms, 1 frame > 50 ms |
| Northwind note playing, 390 px (1,616 elements) | p50 33.3 / p95 33.4, 1 frame > 50 ms |
| PDF: q06 (8 pages) / Northwind (25 pages) | 461 ms / 685 ms |
| PDF: Northwind + 39 problem notes (276 pages) | 24.5 s, with a progress indicator |

Frame times should be re-measured on AC power with Low Power Mode off. Under the 30 Hz cap they show no dropped frames, but cannot show 60 Hz headroom.

## 8. Tests executed

| Run | Result |
|---|---|
| Visual Notes suite (`npx vitest run src/test/vnotes`, `VNOTES_PYTHON` set) | 16 files, **183 pass**, 0 skip. Re-run by me on 2026-12-06: 183/183. |
| Full vitest suite | 261 files: 255 pass, 6 fail. Tests: 8,519 pass, 1,191 fail, 63 skip. **No failure is caused by this work:** |
| — `siteDaily` (1,184), `siteVisualInterview` (3), `sitePyContentLibrary` (1) | No pandas/numpy venv in this worktree. Identical counts fail on baseline 7985e75. All pass with `DAILY_PYTHON` pointed at the main checkout's venv. |
| — `siteStatsStreak` | Already fails on baseline in the IST timezone; passes with `TZ=UTC` |
| — `siteVisualEquivalenceUi` | Flaky under full-suite load; passes alone, here and on baseline |
| — `siteVisualCoverage` | Fails only because `src/site/content/vnotes/` is untracked. Its guard rejects untracked content files. Confirmed by me. Expected to pass once committed (not verified, since nothing is committed). |
| `npx tsc -b` | clean (re-checked by me) |
| `npm run lint` | clean |
| `npm run check:prerender` | clean, 1,493 pages |
| `npm run check:motion-wiring` | ok |
| Playwright regression, Chromium desktop (smoke, learn-hub, learn-hub-release, a11y-basics, ux-redesign) | 74 pass, 3 skip (phone-only), 0 fail |
| `e2e/visual-notes.spec.ts`, Chromium desktop + mobile | 25 pass, 0 fail, 3 skip (downloads are desktop-only by design) |
| Same spec, Firefox + WebKit, desktop + mobile | 51 pass, **2 fail**, 3 skip |

The 2 Firefox/WebKit failures are console errors on pages outside Visual Notes: the code-editor loader on Firefox mobile and a ResizeObserver warning on WebKit desktop. Neither reproduced in 18 follow-up runs on the baseline build or 18 on this build. They look intermittent and not caused by this work, but that is not proven.

Downloads pass in Chromium, Firefox desktop and WebKit desktop. Reduced-motion and spoiler tests pass in all six browser projects.

**Not run:** the axe accessibility scanner (not in the repo), and Supabase sync of favourites (no staging project, the same gap as earlier phases).

## 9. Content accuracy

- **How it was checked:**
  - every shown row and every quoted number in dataset notes is re-computed in PGlite by tests;
  - every SQL result preview is re-run;
  - Pandas/NumPy and trace outputs are re-run in CPython;
  - ER diagrams are checked against the real schema.
  - Agent F spot-read about 40 notes across all kinds and recomputed the Pandas/NumPy numbers.
  - I hand-checked q06, the Northwind relationships, and one Pandas transform.
- **Fixed during QA:**
  - wrong tones on 9 SQL glossary terms;
  - mind-map colours that did not follow the tone rule;
  - "deepest" → "highest" ancestor wording (E-commerce);
  - an HR sample caption and a redrawn recursive-loop flow;
  - an inventory watch-out reworded;
  - one banking key-column tone.
- **Errors in existing question data** (outside this feature; shown in the notes because the notes reuse it):
  - q06's mistakes text explains two `HAVING` errors wrongly. The nested aggregate is a PostgreSQL error, and `AVG(revenue)` is the per-line average, not the customer total.
  - q51 says MySQL "before 8.0" lacks FULL OUTER JOIN; MySQL 8 lacks it too.
  - q16's slug says "correlated", but the query is not correlated.
  - Several `tables` fields contain non-table words (filtered out by the notes).
  - `public/data/datasets/index.json` edge-case text is wrong for HR (salaries are multiples of 500, not rounded to 1,000s) and Sales (line prices never differ from list price). The authored notes use their own checked lists.

## 10. Known limitations

- **Medium:**
  - Flow connectors can cross each other or a label on some complex flows at some widths (HR directory at 360 px, q96 at 640 px).
  - On phones, ER lines can run behind table cards.
  - Some ER relationship labels are dropped at 640/900 px and in the PDF for HR, E-commerce and Inventory, because no clear spot was found. A proper fix needs real edge routing.
  - SQL syntax detection misses patterns in q149, q161 and q186. q149 shows RANK where the query uses DENSE_RANK.
  - The "output columns" annotation lands on a CTE's SELECT instead of the final one.
  - Dataset join-path captions use "→" as though tables were chained.
- **Low:**
  - Python "common mistakes" sections often read as checklists, because they draw only on constraints and hints.
  - 56 Python exercises have no execution trace; their values cannot be reproduced.
  - Traces were recorded on CPython 3.14, while the site runs 3.13.
  - Some boilerplate repeats across problem notes.
  - Favourites share the existing 200-bookmark cap.
  - Inventory groups one query by product name.
- **Maintenance:** after adding or editing a question, exercise or dataset, the stored metadata and results must be refreshed (`VNOTES_WRITE=1` / `VN_UPDATE=1` test runs). The tests fail until someone does, on purpose.
- **Behaviour change:** the Python exercise completion banner now links to Visual notes instead of "Study notes (PDF)". `/study-notes` is still in the navigation, and the SQL question page keeps both links.

## 11. Acceptance criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Any supported dataset has visual notes | Met: 6/6 built-in. Phase 6 datasets not on this branch. |
| 2 | Any supported problem has visual notes | Met: 150/150 SQL, 170/170 Python. Projects Lab not covered. |
| 3 | Hand-drawn, illustrated look | Met (owner to judge). No reference image was received. |
| 4 | Headings, diagrams and annotations animate progressively | Met |
| 5 | Animation controls work | Met (e2e in 3 browser engines) |
| 6 | Reduced motion works | Met (all six browser projects) |
| 7 | Individual note PDFs | Met |
| 8 | Dataset collection PDFs | Met (40-note cap) |
| 9 | PDF layout correct and readable | Met by tests and sample review. Spoiler and font checks pass. |
| 10 | SQL examples use real schemas and valid logic | Met: every query run in PGlite. Existing q06/q51/q16 text errors listed. |
| 11 | Python/Pandas/NumPy accurate | Met for what is shown: outputs re-run in CPython. "Mistakes" depth is limited. |
| 12 | Search and navigation | Met |
| 13 | Links to related problems and datasets | Met |
| 14 | Desktop and mobile | Met at 390/768/1440. Phone ER-line limitation noted. |
| 15 | Existing features still work | Met: no new failures in the full suite or Playwright regression |
| 16 | No fake content or placeholder downloads | Met: GIF is absent rather than stubbed. Statuses are honest. |

## 12. Agent execution log

| Agent | Task ID | Result |
|---|---|---|
| A Design system | ab940eb7eadc3745c | Done: fonts, sketch, 9 diagram types, blocks, paper; registry-wide diagram checks |
| B Dataset + subject notes | a13eb547eec65d356 | Done: 6 dataset + 5 subject notes; light hub metadata |
| C Problem notes | a58e8c5408be0288d | Done: 150 SQL + 170 Python notes; verified results, traces, Pandas/NumPy visuals |
| D Animation, viewer, routes | adc17a3be9e17d268 | Done: hub, note page, Player, routes |
| E PDF + export | a555fb0a7a919e984 | Done: worker PDF, collections, SVG/PNG |
| F Integration + QA | aaf6f1f1036267967 | Done: entry points, coverage, browser QA, perf, regression |

All agents stopped on the 5-hour usage limit at least once (three times in total) and were resumed from their saved state. No work was lost.

## 13. Owner decisions needed

1. **Commit, push, merge, deploy:** approve or request changes. About 55 changed/new paths.
   - Existing app files changed: `routes.tsx`, `site.css`, `types.ts`, `entry-server.tsx`, `navigation.ts`, `mistakes.ts`, seven pages, one Learn component, `scripts/build-site.mjs`.
   - Everything else is new.
2. **Entry size:** accept +4.9 KB gzip (JS + CSS), or have the notes stylesheet injected only on `/visual-notes` pages. That brings the entry back to +2 KB but adds build-script complexity.
3. **Question data errors** (q06 mistakes, q51, q16, `tables` field): fix at the source (the question data comes from the sibling `northwind-sql-practice` repo).
4. **`index.json` edge-case text** for HR and Sales: approve the correction.
5. **Reference image:** send it if the look should be matched more closely.
6. `needs-review` notes are hidden from search engines. 0 notes are affected today. Keep or drop the rule.
