# QA report: sql-note-02 (theory-notes round TN)

Reviewer label: HTS2. Date: 2026-12-19. Converter: TS2.

The review set had 13 theory notes in `frontend/src/site/content/handwritten/note/`: conditional-aggregation, count-case-when, count, filter-clause, group-by, having, min-max, sum, cte-vs-subquery, cte, multiple-ctes, recursive-cte and case.

**Result:**
- 12 notes are published: conditional-aggregation, count-case-when, count, filter-clause, group-by, having, min-max, sum, cte-vs-subquery, cte, multiple-ctes, case.
- 1 note has changes requested: recursive-cte. Its content defect is [major]. Its visual review is also changes-requested, because a provenance-`real` diagram must be redrawn. The note stays `status: "review"`.

Verdicts and notes are in each note's `review` field. The recursive-cte note has a "Content:" line, one numbered line per defect in the form "section / block | wrong | right", a "Verified and fine" line and a "Visual:" line.

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(conditional-aggregation|...|case)\b"` ran before review and again after the verdicts were written. Both runs: 224 passed, 0 failed. The gate re-runs every `run: "pglite"` example and compares its output.
- `npx tsc -b` after the review edits: exit 0.

### Content
- I read each printed source (`frontend/src/site/content/notes/<category>/<ref>.md`) and its note side by side, in full.
- A script checked that every printed fenced block (sql, sql-syntax, text) appears verbatim in the note. Result: 103 of 103 blocks are present, and none is missing.
- I counted every walkthrough and annotation line reference against its code. All of them are correct.
- I re-ran in PGlite 0.5.10 (PostgreSQL 18.6) every error message and behaviour that the prose quotes (scratch: `verify.mjs`, `verify2.mjs`). All of them match:
  - `syntax error at or near "*"`;
  - `FILTER is not implemented for non-aggregate window functions`;
  - `column "orders.ship_via" must appear in the GROUP BY clause ...`;
  - `aggregate functions are not allowed in WHERE`;
  - `column "n" does not exist`;
  - `operator does not exist: orders > integer`;
  - `HAVING COUNT(*) > 50` without `GROUP BY` returns no rows;
  - `CASE WHEN false THEN 1/0 END` returns NULL, and `CASE WHEN x > 5 THEN 1/0 END FROM t` gives `division by zero`;
  - `invalid input syntax for type integer: "none"`;
  - the three multiple-CTE syntax errors;
  - `missing FROM-clause entry for table "p"`, plus a `WITH` inside a correlated subquery that may use `p`;
  - the varchar/text recursive error;
  - both recursive-term errors;
  - `function round(double precision, integer) does not exist`.
- I loaded the full site `public/data/northwind.sql` into PGlite (`verify3.mjs`, `verify4.mjs`) to check claims about the site data. This found the recursive-cte defect.

### Converter points for QA
| Point | Verdict |
|---|---|
| count-case-when: SUM vs COUNT on zero rows | Correct. With no input rows, COUNT gives 0 and SUM gives NULL. With rows but no match, both give 0. The note uses a labelled callout and an executed example. |
| case: `CASE WHEN false THEN 1/0 END` returns NULL, and the replacement example errors | Both verified in PGlite. |
| recursive-cte: "Nancy's reports_to is NULL in the site data" | **Wrong.** See below. |
| recursive-cte: the made-up cyclic example triggers CYCLE | Verified. The 4th row has `is_cycle = true`. It is labelled as not part of the printed note. |
| cte-vs-subquery: the "a CTE cannot be correlated" margin | Verified for both cases (top-level `WITH` and a `WITH` inside the subquery). |
| min-max and multiple-ctes: tie examples with an added ORDER BY | The printed queries are kept verbatim as `code` blocks. The executed copies add only one labelled line. |
| having: `HAVING orders > 3` on a table named orders | Verified: `operator does not exist: orders > integer` (whole-row reference). |
| `provenance: "real"` only on diagrams that show executed values | min-max, sum and recursive-cte are correct as executed against their setups. The recursive-cte setup itself is wrong, though (below). |

### Visual (text evidence only)
- `dualQaStaticTn` + `dualQaPdfTn` with `TN_LABEL=sql-note-02`: 28 passed.
  - Static: 0 broken, 0 long lines, 0 crowded diagrams.
  - PDF: every heading and every code first/last line found. 0 out-of-page, 0 overlaps, 0 blank pages. Pages: 9 to 13 per note.
- DOM JSON from the lead (`sql-note-02-visual-{desktop,mobile}.json`), 390 and 1280 px, light and dark: `bad: []`. Every page has status 200, 0 overflow, 0 empty or clipped SVGs, 0 SVG overlaps, one h1 and no skipped headings, 0 contrast failures and 0 console errors.
- Diagram specs were read for edge direction, node labels against code output, and tones. No defect was found apart from the recursive-cte levels diagram.

## Per note
| Note | Verdict | Issues |
|---|---|---|
| conditional-aggregation | published | none |
| count-case-when | published | none |
| count | published | none |
| filter-clause | published | Optional: the big-idea diagram shows executed counts but is marked `conceptual`. |
| group-by | published | none |
| having | published | none |
| min-max | published | none |
| sum | published | none |
| cte-vs-subquery | published | Optional: the section-5 diagram shows executed values but is marked `conceptual`. The printed "the planner often rewrites it into a join" holds for EXISTS/IN, but the note's own correlated scalar example stays a per-row SubPlan in EXPLAIN. |
| cte | published | none |
| multiple-ctes | published | none |
| case | published | none |
| recursive-cte | changes-requested [major], content and visual | The setup, a callout, a provenance-`real` diagram and 3 outputs state that Nancy has no manager in the site data. In the site data she reports to Andrew. |

## recursive-cte defect ([major])
`frontend/public/data/northwind.sql` sets `reports_to` twice:
- `:169-176` leaves employee 1 NULL;
- `:719-722` ("Org chart (as in the original Northwind)") then sets employee 1 to 2.

The converter read only the first UPDATE. With the full file loaded, the printed iteration list is exactly right:
- anchor: 2;
- next: 1, 3, 4, 5, 8;
- then: 6, 7, 9.

The note says otherwise, in a callout, a diagram, three outputs and its own setup (`recursive-cte.ts:6`). The exact replacements, including the re-run outputs from the real site data, are in the note's `review.notes` (items 1 to 7):
- setup row 1 becomes `reports_to = 2`;
- delete the callout;
- fix the caption;
- redraw the levels diagram (level 1 is Andrew only; level 2 is "1, 3, 4, 8" plus Steven);
- fix the org output, the path output (`Nancy -> Andrew`) and the CYCLE output (`1, 2, false`).

## Systemic findings for the lead
- **The same mistaken data claim is recorded elsewhere.** `docs/dual-format/SOURCE_ISSUES.md:9` (guide:exists-vs-in) says "employee 1 (Nancy) also has `reports_to` NULL". That is false for the full `northwind.sql`. Any published or in-review note that relies on it should be re-checked by loading the whole file, not by reading the first UPDATE. Candidates found by grep, not reviewed here: guide/exists-vs-in, guide/self-join, note/self-join, note/correlated-subqueries.
- **Converter pattern to avoid:** when claiming "the site's data differs from the printed note", run the claim against the fully loaded `public/data/northwind.sql`.
- **No engine defects found.**

## Limitations
- No screenshots, by rule. Rendering defects that only pixels would show (label collisions inside SVGs, wrap quality) are unverified. The DOM and PDF text checks found none.
