# TE08 converter report: daily-engineer-08 (round DL)

Converter: TE08. Reviewer: HTE08. Date: 2026-12-23.
Files: `frontend/src/site/content/handwritten/day/e154.ts` to `e161.ts` (8 files, all new; no earlier partial files existed).
Every day ends `status: "review"`, `review: { content: "pending", visual: "pending" }`, `author: "TE08"`.

## Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:e15[4-9]|day:e16[01]"`: 68 passed, 0 failed.
- `TN_LABEL=daily-engineer-08 TN_IDS=day/e154,...,day/e161 npx vitest run src/test/dualQaStaticTn.test.ts`: 9 passed. No broken references. No label lines over 24 characters (three were shortened). No diagram has more than 12 nodes. Output: `qa/tn/daily-engineer-08-static.json`.
- `npx tsc -b`: see the final line of this report.
- One run of the e154 gate ended with a vitest `EPIPE` error from `exampleRunners.runPy` (`child.stdin.end("")` racing a fast-exiting child). The rerun was clean, and it did not recur in later runs. This is a runner flake, not a note defect.

## Per day
In the code column, "kept" means source fenced blocks reproduced verbatim (no `omittedCode` anywhere). The visual column counts visual blocks; the gate target is 3 to 5. Every source example's printed output was re-run in scratch (CPython from `.venv-daily`, bash on macOS) and matched exactly.

| Day | Topic | Sections | Code kept | Visual blocks (drawn) | New examples | Omitted |
|---|---|---|---|---|---|---|
| e154 | processes, signals, permissions, disk | 17 | 13/13 | 18 (9) | cpython: umask as bit-clearing vs subtraction, 128+n; bash `run: "none"` revision solution (captured from one macOS bash run) | none |
| e155 | Docker basics with PostgreSQL | 15 | 11/11 | 11 (4) | cpython: revision solution (compose checks) | none |
| e156 | packaging and configuring pipelines | 15 | 12/12 | 11 (4) | cpython: file form vs `python -m` (real subprocess run, ModuleNotFoundError vs success); bash `run: "none"` revision solution (captured) | none |
| e157 | Airflow DAGs and tasks | 15 | 9/9 | 14 (8) | cpython: levels checker for the revision task | none |
| e158 | operators and schedules | 15 | 9/9 | 11 (6) | cpython: revision dates for catchup True/False | none |
| e159 | dependencies, XComs, groups, branching | 14 | 10/10 | 10 (4) | cpython: compact branch + join solution | none |
| e160 | retries, backfills, idempotence, SLAs | 17 | 14/14 | 13 (6) | pglite: upsert run twice (2 rows, 200); cpython: revision solution (idempotent load + retry runner) | none |
| e161 | sensors, callbacks, logs, alerting | 17 | 15/15 | 16 (5) | cpython: revision solution (sensor, alert builder, reducer) | none |

All `##`/`###` headings are covered by sections. Quick review ("Key takeaways", "Common mistakes", "Revision notes") is taught in a "Daily review" section, as reference day e098 does. The takeaways card restates the key takeaways. Docker, Airflow, YAML and TOML-file blocks from the sources are shown as `code` with captions saying "shown, not run". No Airflow, Docker or shell output is presented as executed.

## Source issues (for SOURCE_ISSUES.md, Round DL)
1. **e154, Example 2 explanation** [minor]: "777 minus 022 is 755" and "666 minus 077 is 600". As arithmetic, octal 666 − 077 is 567. umask clears bits (`mode & ~umask`). The sheet teaches bit-clearing and runs a CPython check: umask 027 gives 640, while subtraction gives 637. A margin note on the Example 2 section explains the source's wording.
2. **e157, "What runs when"** [minor typo]: "parses every DAG file again and again, again and again on a short interval" repeats the phrase.
3. **e161, Example 5 code** [minor]: `log.handlers.clear()` appears twice in a row. It is harmless; the code is kept verbatim and annotated.
4. **e155, "Docker Compose"** [unverified, not filed]: the lesson says the ports mapping is quoted "so YAML does not read `5432:5432` as a number". Under YAML 1.1 sexagesimal rules that exact value would stay a string; the real risk is values like `22:22`. PyYAML is not installed, so this was not verified. The sheet says neutrally "quoted so YAML keeps it a string".

## Points for QA
- **e159, Example 4**: the comparison "If `full_load` had failed instead" (both reports `upstream_failed`) is the lesson's statement. I confirmed it by running Example 4's code with `full_load` raising an error; the note's caption says so.
- **e157 task-instance state diagram**: the `scheduled → upstream_failed` edge follows the lesson's model (rows start `scheduled`). In real Airflow the task usually has no state yet at that point. The diagram description says it follows the model.
- **e154 Example 3 sequence diagram**: the child bash signals itself. To avoid a self-edge, the diagram shows it as "start; it sends TERM" from the script, with the self-signal in the node sub-label.
- **Source-output captions** say "Output shown in the lesson (it matched one CPython/bash run)". The bash matches are from macOS bash; the site has no shell.
- **e156 example "Both forms, run for real"** starts child Python processes through `subprocess` with `sys.executable`. It writes only inside the runner's temporary cwd (`proj/`).
- **e160 transform (Example 5)**: input rows are the load sequence; output totals are as printed.
- **Visual evidence** is text only (static JSON). No screenshots were taken.

## Not converted
None. All 8 days are converted.

## tsc -b
`npx tsc -b` reports no errors in e154 to e161. It reports 5 errors in other agents' files, which I did not touch: `d069.ts` and `d070.ts` (`highlight` on a TableBlock), `e123.ts` and `e124.ts` (`shape: "doc"` in a vnotes flow node).
