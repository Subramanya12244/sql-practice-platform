# TC08 converter report: daily-common-08 (round DL)

Batch: `day:d058` to `day:d065` (SQL d058 to d060; Python/pytest d061, d062; NumPy d063 to d065). All 8 written from scratch (no files existed). Author `TC08`, `status: "review"`, `review: { content: "pending", visual: "pending" }`.

## Gates (final run, 2026-12-24)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d05[89]|day:d06[0-5]"`: 112 passed, 0 failed.
- `TN_LABEL=daily-common-08 TN_IDS=day/d058,...,day/d065 npx vitest run src/test/dualQaStaticTn.test.ts`: 9 passed. `qa/tn/daily-common-08-static.json`: 0 broken, 0 long label lines, 0 crowded for all 8.
- `npx tsc -b`: exit 0, no output.

## Per day

| Day | Topic | Sections | Drawn (static) | Code kept / source fences | New examples (pglite / cpython / none) | omitted |
|---|---|---|---|---|---|---|
| d058 | EXPLAIN, EXPLAIN ANALYZE, plan nodes | 15 | 6 | 14 / 14 | 4 / 0 / 1 | Key takeaways (takeaways card) |
| d059 | Sargable predicates, SELECT *, NOT EXISTS, measuring | 14 | 4 | 14 / 14 | 4 / 0 / 1 | Key takeaways |
| d060 | Transactions, ACID, views, materialised views, checkpoint | 13 | 4 | 15 / 15 | 2 / 1 / 2 | Key takeaways |
| d061 | assert, pytest discovery, failures, pytest.raises | 14 | 5 | 15 / 15 | 0 / 3 / 1 | Key takeaways |
| d062 | Fixtures, parametrize, tmp_path, Mock, monkeypatch | 15 | 4 | 14 / 14 | 0 / 4 / 1 | Key takeaways |
| d063 | ndarray creation, shape, dtype, reshape | 15 | 13 | 12 / 12 | 0 / 5 / 0 | Key takeaways |
| d064 | Indexing, slicing, masks, fancy indexing, views/copies | 15 | 19 | 13 / 13 | 0 / 3 / 0 | Key takeaways |
| d065 | Vectorisation, ufuncs, broadcasting | 14 | 21 | 12 / 12 | 0 / 3 / 0 | Key takeaways |

Every source fence is reproduced verbatim (`bash` and `sql-syntax` fences as `text` / `sql` code blocks). No `omittedCode`.

## Verification of source outputs
Every printed source output was re-run and matches exactly:
- SQL (d058 to d060): PGlite with `public/data/northwind.sql`, each block in BEGIN..ROLLBACK, as the course runner does. Extra claims checked too (d059: the `NOT IN` hashed-subplan plan, the `SELECT *` plain Index Scan, the two customers FISSA and PARIS; d058 revision-task plans and counts).
- Python (d060 examples 4 and 5, d062 example 5, d063 to d065): `./.venv-daily/bin/python -I` (Python 3.14.6, NumPy 2.5.5).
- Shell plus pytest (d061 examples 2 to 6, d062 examples 1 to 4 and 6): each run in a fresh scratch folder with the venv's pytest 9.2.0. Output identical. Captions say "Output shown in the lesson (re-run here ...: identical)".

## Source issues (for SOURCE_ISSUES.md "## Round DL")
1. **d065, Common mistakes:** the lesson quotes `math.sqrt` on an array as `TypeError: only length-1 arrays can be converted`. NumPy 2.5.5 says `only 0-dimensional arrays can be converted to Python scalars`. The note's example shows the verified message and names the older wording. The common-mistakes bullet uses the verified message. [minor]
2. **d064, Revision task:** "a[0, 0] is 100 after the view edit and 1 after the copy edit". If you repeat the copy step on the same `a`, it still holds 100. The check is true only if `a` is rebuilt first. The note's step text and solution rebuild `a` and say so. [minor, wording]
3. **d063, browser int width:** the claim that the lessons' browser Python defaults to `int32` could not be re-run without a browser. The note labels it as the lesson's statement.

## Points for QA
- **Run "none" examples.** Two kinds:
  - Revision solutions that need Northwind (d058, d059, d060 SQL). The outputs are summaries of real PGlite runs against `northwind.sql`, labelled that way.
  - Revision solutions that need pytest (d061, d062). The outputs come from real pytest 9.2.0 runs in scratch, labelled that way.
  - d060 also has an "aborted transaction" sequence. Its error messages come from a PGlite run that sent the statements one at a time; the gate's runner stops at the first error.
- **cpython examples are stdlib plus NumPy only**, so pytest is never imported by the gate. Two of them are explicitly labelled sketches, not pytest:
  - d061: discovery by name.
  - d062: a yield fixture as a generator.
- **d062 "Patch where the name is looked up"** uses `types.ModuleType` plus `exec` to simulate two files in one script. Check that this is readable enough.
- **d058 scan-node example** shows the Bitmap Heap Scan. Its walkthrough cites separate PGlite runs for Index Scan, Index Only Scan and Seq Scan on the same table without the sensor index; those runs were done in scratch.
- **d058 Merge Join example** uses `enable_hashjoin` / `enable_nestloop` switches. It is labelled as for experiments only.
- **The d060 trace** is an outline (pseudo-lines), and its caption says so. The tentative balance 60 follows from 100 - 40.
- **Composite pictures.** These `transform` blocks combine printed values from several examples, and each caption says which:
  - d058: estimate vs actual.
  - d059: Examples 1 to 3.
  - d060: REFRESH.
  - d063: Example 5.
- **Label check:** the static check reports no label line over 24 characters. Watch these long code labels at 390 px:
  - d065 compare side titles (`a * b is a matrix product`);
  - d064 array names, such as `a = np.array([10, 20, 30, 40, 50])`. This one is an array name, not an SVG node label.
- **No screenshots and no browser were used.** Visual evidence is limited to the static JSON and the diagram specs.

## Not converted
None. All 8 days are complete.
