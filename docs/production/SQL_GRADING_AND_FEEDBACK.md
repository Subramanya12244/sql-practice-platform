# SQL grading and feedback (production closure, 2026-12-25)

Scope: the in-browser SQL grader (`frontend/src/site/lib/sqlRunner.ts` `submit`, `lib/resultCompare.ts`), the clause line under a
wrong submit (`lib/clauseDiff.ts`, audit F1), the "Fix it" worked fix under an SQL error (`lib/errorFix.ts`, audit F4), and the
data-integrity checks for share links, the Python workspace and merged PDFs. Every statement below is backed by a test that was
run; file names are under `frontend/src/test/`.

## 1. Grading behaviour (H1)

The reference runs first (trusted), then the learner's query in a transaction that is always rolled back, then, only after a
visible pass, both again on hidden rows. Grading was not loosened in this round.

| Case | Behaviour | Test |
|---|---|---|
| Other aliases, whitespace, tabs, keyword case, `GROUP BY 1` | accepted (same rows) | siteGradingCoverage "equivalent queries" |
| JOIN vs old-style WHERE join, `USING`, derived table, CTE, EXISTS / IN semi-join | accepted | siteGradingCoverage |
| Comments, trailing semicolon | accepted | siteGradingCoverage |
| Order not required | any order of the same rows passes | siteGradingCoverage "order" |
| Order required, named keys | key sequence compared; rows tied on every key may come in any order; NULLS FIRST vs LAST is a difference | siteGradingCoverage "order" |
| Order required, no named keys | exact row sequence | siteGradingCoverage "order" |
| Duplicates | missing or extra DISTINCT fails with a duplicates diagnosis; UNION ALL vs UNION fails | siteGradingCoverage; siteGradingAuditFix R04, FE-1 |
| NULLs | NULL is its own value: NULL vs '' fails, NULL vs 0 fails, NULL = NULL | siteGradingCoverage; siteGradingAuditFix CU-G |
| Empty results | both empty pass; empty vs rows fails either way; an empty result still needs the right columns | siteGradingCoverage |
| Aggregates | COUNT(*) vs COUNT(col) with NULLs fails; the same average computed another way passes; wrong grouping fails | siteGradingCoverage |
| Column names | compared trimmed and case-insensitively, in order. A different alias, swapped order, extra or missing column fails. Note: a quoted mixed-case alias (`"Product_Id"`) is accepted for `product_id`, by design | siteGradingCoverage "column names" |
| Numeric precision | numbers by column type, rounded to 1e-6 (float noise ignored, a cent is not); float vs numeric of the same value passes; a different ROUND fails with a rounding diagnosis | siteGradingCoverage; siteGradingAuditFix CU-G |
| Dates | compared as dates; a date computed another way passes; a date returned as text fails (text is exact); another day fails | siteGradingCoverage "dates" |
| Invalid / incomplete SQL | "Your query has an error." with PostgreSQL's message (syntax error at end of input, unterminated string, unknown column, division by zero); never a pass | siteGradingCoverage |
| `SELECT FROM t` (no columns) | runs, wrong shape, fails | siteGradingCoverage |
| Empty or comment-only text | "Write a query first." / not a pass | siteGradingCoverage |
| Several statements | the last statement that returns rows is graded (documented behaviour) | siteGradingCoverage |
| Dangerous statements, practice page | the policy derived from the reference refuses DELETE / DROP / UPDATE / CREATE before anything reaches the database; data unchanged | siteGradingCoverage "dangerous statements" |
| Dangerous statements, no policy (Playground) | run inside a rolled-back transaction; data intact afterwards | siteGradingCoverage |
| Transaction control (COMMIT, BEGIN …) | refused, also when hidden behind strings or comments | siteGradingAuditFix AR-F |
| Runaway cross join | read up to `gradeRowCap` inside the database, diagnosed as row_limit | siteGradingAuditFix AR-D |
| Timeout (8 s) | `submitQuery` returns `error_type: "TIMEOUT"`, the worker is terminated, the next submit starts fresh; no attempt recorded | siteGradingEngine; siteSqlRuntimeReliability |
| Database did not start (dataset failed to load, or past the 60 s start-up limit) | `error_type: "STARTUP"`, never a verdict | siteGradingEngine; siteBrowserDbStartup |
| Dataset missing (no tables) or engine closed during submit | `submit` throws (never a verdict); PracticePanel files the throw as CLIENT: no attempt, no mistake | siteGradingCoverage "engine failure"; siteGradingAuditFix "engine failures" |

## 2. The clause line under a wrong submit (H2, F1)

The grader's diagnosis (how the rows differ) is a fact. Which clause caused it is a heuristic read of the learner's SQL. The
line under a wrong submit (`diagnoseSubmit`, shown by `ResultExtras.ClauseLine`) now says which of five situations it is in:

| Status | Label shown | When |
|---|---|---|
| `syntax_error` | Confirmed syntax error | PostgreSQL reported a syntax error (no rows compared) |
| `execution_error` | Confirmed execution error | PostgreSQL rejected or stopped the query (unknown column, division by zero …), also "only on the hidden data" (then with a *possible* cause) |
| `probable_semantic` | Most likely issue, check this clause: X | exactly one clause is the suspect; the sentence says "probably", "may" or "seems" |
| `result_mismatch` | Result mismatch | rows differ but no single clause stands out, or two diagnosis lines point at different clauses (then it says "more than one way … Possible cause: more than one mistake" and names no clause) |
| `unknown` | Cause unknown | a wrong result with no diagnosis |

No line for a pass, an empty editor or a refused statement. Only PostgreSQL-reported errors are labelled "Confirmed". The old
heading "Where it first went wrong:" (a certainty) is gone. Nothing reads the reference SQL; the only answer-side facts repeated
are the row counts and the expected ORDER BY keys the grader already prints as "Expected order: …".

Changes: `lib/clauseDiff.ts` (hedged wording for every heuristic sentence; `diagnoseSubmit`; several suspects → no clause;
`FROM a, b` comma joins and CROSS JOIN with extra rows now blame the missing join condition instead of "no WHERE"),
`lib/resultCompare.ts` (a rounding or NULL-vs-0 diagnosis now also reports the rows missing or extra outright, so it is never
read as the whole story; display only, verdicts unchanged), `site/components/ResultExtras.tsx`, `components/ResultsPanel.tsx`
(the line shows for every wrong submit, errors included).

Tests: siteClauseDiffCertainty (23: wrong WHERE, missing join condition as CROSS JOIN and as commas, wrong join type, fan-out,
GROUP BY, HAVING, wrong column, wrong aggregate, ORDER BY, LIMIT, NULL vs 0, empty expected, empty actual, several mistakes,
valid-but-unexpected, unknown, syntax, execution, hidden-data error, no line cases, and a sweep over every case for wording and
for 25-character pieces of the reference); siteClauseDiff (15, wording updated).

## 3. "Fix it" (H3, F4): per SQLSTATE

Source of truth: `lib/errorFix.ts` (`errorFix`), rules in `lib/errorRules.ts`, scope helpers in `lib/errorHelp.ts`. Pure
functions: no network, no storage, no telemetry (siteErrorFixLoop spies on `fetch`). "Fix it" only replaces the editor text
(`PracticePanel.applyFix` → `EditorApi.setValue`); it never runs or submits. The button shows only for a Run result of type
SQL_ERROR that is not stale and not from a selection run (siteErrorFix "results panel").

| Code | Trigger (PostgreSQL message) | Explanation shown | Corrected SQL ("Fix it") when | Preconditions | Safety | Ambiguous → text only |
|---|---|---|---|---|---|---|
| 42703 | `column "x" does not exist`, `column t.x does not exist`, `column "x" of relation "t" does not exist` | `Fix: change x to y.` / single quotes for text / SELECT alias note | exactly one schema column is nearest (ties refuse), or a double-quoted name that is not a column becomes a single-quoted string | the schema catalog is loaded | renames only unquoted code tokens (strings and comments untouched); a qualified fix renames only `t.x` uses | SELECT alias used in WHERE / GROUP BY; no close name; two equally close names |
| 42P01 | `relation "x" does not exist`, `missing FROM-clause entry for table "a"` | `Fix: change x to y.` / use the alias you gave the table | one nearest table name; one nearest alias in scope | catalog loaded (tables); aliases read from the SQL | renames code tokens only | no close table or alias |
| 42601 | `syntax error at or near "t"`, `syntax error at end of input`, `each UNION query must have the same number of columns` | keyword to fix, comma to remove, clause order, unfinished clause | a misspelt keyword (one edit, two for 7+ letters, adjacent swap counts as one, exactly one keyword that close) at or right before PostgreSQL's position; a comma right before FROM / WHERE / GROUP / ORDER / HAVING / LIMIT; a trailing comma | PostgreSQL's error position, or a single occurrence of the token | splices one span | open parenthesis, unfinished clause, column-count mismatch, anything else |
| 42803 | `column "x" must appear in the GROUP BY clause …`, aggregate in WHERE, nested aggregate | add to GROUP BY *or* wrap in an aggregate; move to HAVING; use a CTE | never | none | adding a GROUP BY column changes the row grain, so only the learner can choose | always text only |
| 42883 | `function round(double precision, integer) does not exist`, `operator does not exist: a = b`, `function f(…) does not exist` | cast to numeric; cast one side; check spelling | ROUND with exactly one ROUND call: cast its first argument to numeric (parenthesised when not simple); a misspelt function with one nearest known name | for the function rename a function list must be passed (the editor hover passes one; the results panel passes only the catalog, so there it stays text only) | the cast cannot change rows or grouping; the rename touches calls only | operator mismatch; several ROUNDs; argument already numeric; unknown function with no list |

Verified on real errors (siteErrorFixLoop, PGlite + Northwind): each broken query is run, fixed, run again until it succeeds or
no mechanical fix is left. Nine cases end in a successful run after one or two fixes; each fix touched at most 12 characters
(edit distance) and kept strings and comments byte-for-byte; the same input always gave the same fix; no fix led back to SQL
already seen and no fix was offered twice in a row. Six ambiguous cases stop at a text-only fix. A qualified 42703 fix renames
only `t.x`, so an unqualified use of the same misspelling becomes a second, separate fix (two rounds, never a loop).

One undoable edit: Monaco `setValue` wraps `executeEdits` in `pushUndoStop` before and after (`lib/editor/monacoApi.ts`);
CodeMirror dispatches one full-document change with `userEvent: "input.api"` (`lib/editor/cm/CmEditor.tsx`), which CodeMirror's
history never joins with typing (only `input.type*` and `delete*` join). siteErrorFixLoop checks that on CodeMirror's own
history: after typing then Fix it, one undo restores the typed text and a second the original. siteErrorFixPanel checks that
Fix it puts the text in the editor and runs nothing.

## 4. Data integrity (J1 to J3)

**Share links** (`lib/shareLink.ts`): the cap is 8,000 characters (UTF-16 code units), not 4 KB. siteShareRoundTrip (24) proves
`decode(encode(x)) === x` through a real URL for combining marks (no normalisation), ZWJ emoji, CRLF / CR / LF, tabs and trailing
whitespace, control characters and NUL, U+2028 / BOM, a lone surrogate, RTL / CJK, Python indentation and file name, a 500-line
query; incompressible and all-escaped content exactly at the cap; 4,000 emoji pass and one more character is refused with the
cap message. Malformed tokens (empty, version only, bad base64, padding, non-deflate bytes, future version, truncated real links,
invalid UTF-8) all return an error result, never code. No defect found.

**Python workspace** (`site/components/PythonWorkspace.tsx`). Two real defects, fixed:
- Rename checked `files[nextName]` for truthiness, so renaming onto an existing *empty* file (for example an emptied `main.py`)
  silently replaced it. Now an existence check; refused with "A file named … already exists."
- An emptied `solution.py` draft (`""`) was treated as "nothing saved" and the starter came back. Now only a missing draft is.
- New-file creation used the same truthiness check; now an existence check (no behaviour change for non-empty files).

sitePyFilePersistence (12): empty and whitespace-only files load as saved; a new empty file survives a reload; rename keeps the
content and survives a reload; renaming onto an empty file, a traversal, an absolute path or a name with spaces is refused and
nothing changes; a run ending in a syntax error, runtime error, timeout or load failure, and Check Tests that error, change no
file (the run receives every file, empty ones included). Both fixes were confirmed by reverting them: those two tests fail.

**Merged PDFs**. One real defect, fixed: `lib/vnotes/pdf/render.ts` rendered with pdfmake's `getBuffer`, which builds the
document inside a promise callback pdfmake never handles. A layout error (pdfmake throws strings such as `Node id 'x' already
exists`) became an unhandled rejection and the request never settled: the worker never answered, so the export showed no error
(the earlier stall; the duplicate ids were fixed, the hang path was not). It now builds with `getStream()` (synchronous, so the
error is caught and the promise rejects) and reads the bytes exactly as pdfmake's own `_flushDoc` does. All fonts come from
`vfs` and no image is a URL, so `getBuffer`'s URL pre-fetch had nothing to do. The rejection reaches the worker's existing
catch → `renderDualPdf` rejects → `runDualExport` records "Merged PDF part 1: …" for every section of that part → the export's
failure list with Retry. dualPrintedPdf (+4): three handwritten notes (unique ids, order kept, more pages than one note, page
numbers on every page), printed / handwritten / printed order kept, a duplicate-id document now rejects with
`Node id 'same' already exists` instead of hanging (it hung 30 s before the fix), a merged build that throws becomes a recorded
failure. Object URLs: `saveBlob` (`lib/vnotes/pdf/index.ts`) revokes after 30 s.

## 5. Open items (not changed in this round)

- `site/components/dual/export/DualExportBody.tsx` (not in this round's ownership): `saveZip` sets an error message but it is only
  rendered in the "error" phase, so a failed ZIP build after a finished export shows nothing; `savePart` awaits `saveFile`
  without a catch. Suggested fix: render `error` in the done phase too and wrap `savePart`.
- Column names compare case-insensitively even for quoted identifiers (documented above); tightening it would change verdicts.
- Several statements: the last result with columns is graded; a learner's earlier SELECTs are ignored.
- The Python workspace accepts saved file maps whose values are not strings (only arrays are rejected).
