# H3 QA report (finished by H3r)

H3 wrote content verdicts for 16 of the 17 notes and the PDF run (`h3-pdf.json`), then was cut off. H3r (2026-12-16) re-checked those verdicts against CONVERTER_BRIEF rule 9 and kept them all. H3r wrote the missing content verdict (`shortcut/ctes`) and ran the visual review for all 17 notes. Each note's `review.reviewer` is now `H3r`. Each note's `review.notes` holds H3's content note, plus an H3r visual note.

**Result: 11 published, 6 changes-requested** (5 content, 1 visual).

## Checks run
- **Content, `shortcut/ctes` (H3r):** read the source (`content/shortcuts/ctes.json`) and the note side by side. The hash `fdf042d786e7` matches. All 6 PGlite examples were re-run (PGlite 0.5.10). A NOT MATERIALIZED plan was added as an extra check.
- **Rule 9 re-audit of all 17 notes (H3r):** a script (vite-node) dumped every diagram's nodes and edges, every walkthrough, annotation and trace line ref next to the code line it points at, and every label over 24 characters. Every edge, node meaning and line ref was read against the code.
  - `python-virtual-environments` architecture edge `project-b/.venv -> CI and Docker image` ("same pins"): kept. It reproduces the source Mermaid (`envB --> ci`).
- **Visual:** `DF_DIST=dist-site-h3r VITE_DF_DUAL_PREVIEW=1 node scripts/build-site.mjs`, served on port 4397. Then `E2E_BASE_URL=http://localhost:4397 H3R_SHOTS=1 npx playwright test e2e/dual-qa-h3r.spec.ts --project=desktop --project=mobile` (a copy of H3's spec with H3r output paths). Both runs passed.
  - Checks at 390 px and 1280 px, light and dark, reduced motion: status, console errors, overflow, switcher, heading order, SVG emptiness, clipped or overlapping SVG text, and axe contrast.
  - All 68 page checks came back clean: `h3r-visual-desktop.json` and `h3r-visual-mobile.json`.
  - Every mobile-dark figure screenshot was read (`screens/H3r/`, 207 PNGs). The desktop-light screenshots were sampled.
- **PDF:** `npx vitest run src/test/dualQaPdfH3.test.ts` was re-run: 17/17 passed, and `h3-pdf.json` was rewritten. No missing heading, nothing outside the page, no blank page.
  - The only finding was `shortcut/basics` p7 `"BY" x "."`. Rendering the page showed it is the full stop after inline code `ORDER BY` in the Quick revision, so it is a false positive.
- **End steps:**
  - `npm run klib:index`: 4 written, 8 unchanged.
  - `npx vitest run src/test/handwrittenNotes.test.ts src/test/dualEngine.test.ts`: 1792 passed, 2 skipped.
  - `npx tsc -b`: exit 0.
  - The other agents' `dualQa*` PDF tests were not re-run, because they overwrite those agents' JSON files.

## Verdicts

| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| note:python-lambdas | passed (H3) | passed | published | none |
| note:python-logging | passed (H3) | passed | published | none |
| note:python-loops | changes-requested (H3) | passed | review | `how-it-works` generator sequence: StopIteration has no preceding `next()`, and only 2 of the 3 yields of `read_lines()` are drawn |
| note:python-modules-packages | changes-requested (H3) | passed | review | `how-it-works` import flow stores in `sys.modules` after running the code. CPython stores the module first, and the note's own circular-import diagram relies on that |
| note:python-numpy | passed (H3) | passed | published | none |
| note:python-oop | changes-requested (H3) | passed | review | (1) `mistakes` last walkthrough `[21, 27]` should be `[21, 28]`, and it says `o.is_large` where the code has `Order(1500.0).is_large`. (2) `big-idea` node/caption `o1` should be `o`, as in the section-4 example |
| note:python-pandas | passed (H3) | passed | published | none |
| note:python-regex | changes-requested (H3) | passed | review | `mistakes` compare, "Do" item 3: `.*?` is a lazy quantifier, not a specific class, and it does not prevent catastrophic backtracking |
| note:python-variables-data-types | passed (H3) | passed | published | none |
| note:python-virtual-environments | passed (H3) | changes-requested | review | `how-it-works` sequence diagram (rule 9): message labels are 45-60 chars and a lane sub is 39 chars. At 390 px the lanes are about 90 px, so tokens are hard-split mid-word (`.venv/lib/pytho\|nX.Y/site-pack\|ages`). Fix: lines of 24 chars or fewer, e.g. `1. python3 -m venv .venv`, `2. activate: PATH first`, `3. pip install → .venv`, `4. sys.prefix = .venv`; lane sub `bin/ · lib/ · pyvenv.cfg`. Desktop is fine |
| shortcut:aggregations | passed (H3) | passed | published | none |
| shortcut:basics | passed (H3) | passed | published | none (PDF p7 overlap is a false positive) |
| shortcut:comparisons | passed (H3) | passed | published | none |
| shortcut:ctes | passed (H3r) | passed | published | none. The 6 PGlite runs match: 1/2 vs 1/3 fan-out; series 1-5; org levels 1,2,2,3; MATERIALIZED plan with `CTE x` + `CTE Scan`; plain and NOT MATERIALIZED plans inlined; DELETE CTE gives 2 lines / 5 units, and 4 lines are back after ROLLBACK |
| shortcut:dates | passed (H3) | passed | published | none |
| shortcut:filtering | passed (H3) | passed | published | none |
| shortcut:interview-revision | changes-requested (H3) | passed | review | (1) `joins` fan-out flow: `agg` has no incoming order-lines edge. (2) `habits` is titled "as a loop" but has no return edge |

## Engine defects (do not fail a note)
- **Narrow sequence lanes on phones:** a 3-lane sequence diagram at 390 px gives lanes of about 90 px, so even 15-character identifiers are hard-broken (`sys.base_prefi|x` in python-virtual-environments). Lanes should use the full width, or the hard-break should prefer `.`, `/` and `_` boundaries.
- **Mobile data tables hard-split headers and cells mid-word:** `order_i|d`, `custom|er_id`, `German|y`, `left_on|ly` (python-pandas examples/merge figure); `unit_pr|ice`, `quantit|y` (python-modules-packages); `ROW_NUMBE|R`, `DENSE_RAN|K` (shortcut-comparisons ranking table).
- **Edge routing in python-modules-packages (architecture, mobile):** the `tests -> etl.transform` and `etl.extract -> etl.transform` arrows meet at one point, so the arrowheads read as a two-way arrow. An edge also crosses the group label "package etl (importable, testable)".
- **PDF "Printed version" link:** the link text is the handwritten title ("Basics shortcuts, by hand"), not the printed sheet's title. Seen in shortcut/basics p7; likely engine-wide.
- No contrast, clipping, overlap or blank-page flags in this set. B2r's fixes appear to be in this build.

## Converter patterns to avoid
- **Diagram flow drifting from the real control flow:** a missing request before a reply (loops), the cache step placed after execution (modules), a missing source edge into an aggregation node (interview-revision).
- **Diagram text that does not match the code beside it:** node or variable names differ from the example (oop `o1` vs `o`); a walkthrough range ends on a blank line (oop).
- **Sequence-diagram messages written as full sentences:** keep messages to 24 characters or fewer per line, and move detail into `desc` or a caption (venv).

## Files written by H3r
- `frontend/src/site/content/handwritten/note/*.ts` and `shortcut/*.ts` for the 17 notes: `review` and `status` fields only.
- `frontend/e2e/dual-qa-h3r.spec.ts`.
- `docs/dual-format/qa/h3r-visual-desktop.json`, `docs/dual-format/qa/h3r-visual-mobile.json`, `docs/dual-format/qa/screens/H3r/` (207 PNGs), `docs/dual-format/qa/h3-pdf.json` (rewritten, same findings), this report.
- `src/site/content/klib/generated/*`, regenerated by `npm run klib:index`.
