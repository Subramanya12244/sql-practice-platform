# HX7 re-check: de-note-04 fixes (etl-full-load, etl-idempotency, spark-architecture)

Verdict: all 3 passed, status published, reviewer HX7. No commit, push or deploy.

- Diffs vs pre-fix copies: only the fix line and the review block differ in each note. Fix text matches HTD4 "right" text exactly.
- etl-full-load (line 482): `.venv-daily/bin/python` 3.14.6: `conn.in_transaction` is False after `DROP TABLE` inside `with conn:`. An exception before the rename leaves the old table dropped (only `t_new` remains). Note has "Option 2" (line ~135) with the renames inside `BEGIN; ... COMMIT;`, so the pointer is valid.
- etl-idempotency (line 352): ledger code line 2 is the INSERT claim, lines 4-5 the SELECT with EXISTS, so the check runs after the claim and is true on the first run. Example "Claiming the same batch twice" is at line 219 (ledger example at line 324) and uses RETURNING with COUNT(*) (0 on retry).
- spark-architecture (line 36): Mesos deprecated in Spark 3.2, removed in Spark 4.0: correct.
- Lead evidence read: de-note-04-fix-static, -fix-pdf, -fix-visual-desktop, -fix-visual-mobile: all clean.
- Gate: `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(etl-full-load|etl-idempotency|spark-architecture)"`: 34 passed.
