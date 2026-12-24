# TE07 converter report: daily-engineer-07 (round DL, 2026-12-23)

Files: `frontend/src/site/content/handwritten/day/{e145,e146,e147,e148,e149,e150,e151,e153}.ts`. No earlier files existed (nothing to resume). Every day: `author: "TE07"`, `status: "review"`, `review: { content: "pending", visual: "pending" }`, `sourceHash` taken from the source as it is now.

## Per day

| Day | Topic | Sections | Drawn diagrams | Visual blocks | Source code kept | New examples (all executed) | Omitted |
|---|---|---|---|---|---|---|---|
| e145 | Star/snowflake, surrogate keys, conformed dims | 16 | 8 | 15 | 13/13 | 1 pglite (NULL key vs inner join) | Key takeaways (takeaways card) |
| e146 | SCD types 1/2/3 | 16 | 8 | 12 | 13/13 | 2 pglite (half-open vs BETWEEN; `<>` vs IS DISTINCT FROM) | Key takeaways |
| e147 | Star DDL in PostgreSQL | 17 | 6 | 11 | 12/12 | 1 pglite (SQLSTATE per constraint, identity sequence lag) | Key takeaways |
| e148 | Loading facts and dimensions | 17 | 6 | 14 | 11/11 | 1 pglite (staged = inserted + skipped + rejected) | Key takeaways |
| e149 | Partitioning and indexing | 16 | 5 | 12 | 14/14 | 2 pglite (expression on key does not prune; PK/partition rules by SQLSTATE) | Key takeaways |
| e150 | Materialised views, aggregate tables | 16 | 5 | 12 | 14/14 | 3 pglite (retry double count; distinct counts not additive; CONCURRENTLY w/o unique index) | Key takeaways |
| e151 | Analytical queries on the star | 16 | 4 | 9 | 14/14 | 3 pglite (running total; LAG over gap vs grid; keys vs customers) | Key takeaways |
| e153 | Shell scripting and cron | 17 | 6 | 11 | 12/12 | 2 cpython (shlex word splitting; Python vs cron weekday) | Key takeaways |

Every source `sql run` and `python run` block (e145-e151, e153 Example 5) was re-run during conversion (PGlite via the frontend's `@electric-sql/pglite`; `./.venv-daily/bin/python -I`) and matched the printed output; captions say so. Source outputs stay plain `code` blocks labelled "Output shown in the lesson". Bash blocks are `lang: "text"` code blocks (no shell runner on the site); they were also run locally with macOS bash 3.2.57 for verification only.

Gates (final): `handwrittenNotes.test.ts -t "day:e145|...|day:e153"`: 78 passed. Static check (`TN_LABEL=daily-engineer-07`): 9 passed, 0 broken, 0 crowded; one long line left: e147 `information_schema.columns` (26, unsplittable code token). `npx tsc -b`: exit 0.

## Source issues

1. **e153 Example 3, third output line** [minor]: prints `unset variable stopped the subshell with 1`. macOS bash 3.2.57 prints `127`; zsh gives 1, dash 2. The exact code depends on the shell/version; the sheet keeps the printed output, labels it, and states the difference in the caption.
2. **e148 Example 5** [minor, pedagogical]: fills the failed lookups of `C099` and `P999` with key 0, while the lesson's own rule (and Common mistake "Key 0 for every unknown") says a business key that is present but not yet in the dimension gets an inferred member; key 0 is for a null business key. The sheet adds a warning callout; it does not change the code.
3. **e145 vs e146 narrative** [minor]: e145 describes C003 moving "from Portugal to Spain" (and its next-day prep repeats it), but in the seeded data C003 is `DE`, and e146 says "Germany to Spain". The sheet follows each day's own text (e145 diagram uses PT/ES as the lesson's illustration, surrogate values marked illustrative).
4. **e151 Example 1** [cosmetic]: `LIMIT 6` returns only 4 rows (in the seeded January each category's sales come from one country). The caption explains it.

## Points for QA

- e145 "Surrogate keys make history possible" diagram uses surrogate values 3 and 13 for a PT→ES move; labelled illustrative in the caption (the lesson's text has no keys for that scenario).
- e147 new example uses a `DO` block that logs SQLSTATEs into a table (errors would abort PGlite). The `quantity NULL` row is deliberately accepted because that example's `quantity` column has no `NOT NULL`, to show the lesson's "CHECK on NULL passes" point.
- e149 `0A000` / `23514` codes and the "expression does not prune" plan are from PGlite (PostgreSQL 18); plan text may differ on other versions, as the lesson warns.
- e150 CONCURRENTLY example output includes PostgreSQL's error message text (`55000 cannot refresh materialized view "public.mv_total" concurrently`).
- Walkthrough ranges were checked against each example's lines: none starts or ends on a blank line, and each covers the final statement.
- e153 code annotations on heredoc scripts count lines of the whole block (line 1 = `mkdir work && cd work`).

## Not converted

Nothing. All 8 days converted.
