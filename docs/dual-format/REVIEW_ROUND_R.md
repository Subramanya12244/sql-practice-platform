# Review round R: finishing every note in review (2026-12-18)

Owner instruction (2026-12-18): "take up only in review and complete, and deploy the published one". Round R reviews every note whose status is `review`. It converts no new sources and does not touch parked "not started" sources.

Read `docs/dual-format/QA_BRIEF.md` first; it is the protocol. Then follow this file, which overrides that brief in the points below.

## Changes from QA_BRIEF.md
1. **Shared preview, no builds of your own.** The lead serves one preview build of every review note at `http://localhost:4500` (`frontend/dist-site-rv`). Do not run `build-site.mjs`.
   - Wait until the server answers: `curl -s -o /dev/null -w '%{http_code}' http://localhost:4500/` returns 200. Wait with a background until-loop, not with repeated sleeps.
   - After fixes, the lead rebuilds once and tells you.
2. **Own Playwright output folder.** Copy `frontend/e2e/dual-qa-p2c.spec.ts` to `frontend/e2e/dual-qa-<label>.spec.ts` and point it at port 4500. Run it with `--output=test-results-<label>`. A shared `test-results/` makes the agents delete each other's trace files.
   - For the PDF check, copy `frontend/src/test/dualQaPdfP2c.test.ts`.
3. **Do NOT run `npm run klib:index` or `dual:status`.** The lead runs them once, at the end. Also skip the full suite. Run only the gate for your own ids:
   - `npx vitest run src/test/handwrittenNotes.test.ts -t "<type>:<ref>"`
   - plus your own PDF test.
4. **Minor defects.** Tag each defect [minor] or [major]:
   - [minor]: local wording, a label, a line reference, or one edge or cell inside one block.
   - [major]: missing coverage, a redrawn concept, or new examples.
   - Write each defect as "section / block | wrong | right", giving the exact replacement text. The lead applies [minor] fixes and sends them back to you to re-check.
5. **Concurrency.** Before you write a note's `review` and `status` fields, check that its mtime is more than 5 minutes old. Another agent may be writing it. If it is newer, wait.
6. **Token discipline.**
   - Do not re-read a file you have already read.
   - Do not start subagents.
   - Keep large output out of context: grep, tail, or write it to a scratch file.
   - Final report: 15 lines or fewer, with file:line references. Use `docs/dual-format/qa/P2_CHUNK3_REPORT.md` as the model for your `<label>_REPORT.md`.
7. **Known source issues** are in `docs/dual-format/SOURCE_ISSUES.md`. A note that copies a printed error without correcting it, or without labelling it, fails content [minor].
8. **Engine defects** are known and do not fail notes; see the open list in `PARKED.md`. Examples: raw markdown in SVG, mid-token wraps at 390 px, edges routed through other nodes, `>=` ligatures, table header wraps.

## Sets
| Label | Notes | Author |
|---|---|---|
| HL1 | lesson: group-by-having, joins, subqueries, ctes, set-operations, case, string-functions | C |
| HL2 | lesson: date-time, window-functions, modifying-data, ddl-constraints, indexes-explain, transactions; cheatsheet: main | C; A |
| HRA | day: a108, a109, a110, a111, a112, a114, a115, a116 | F9/F9r |
| HRD | day: d026, d027, d028, d029, d030, d031, d032, d033 | F8/F8r |
| HRE | day: e109, e110, e111, e112, e114, e115, e116, e117 | F10r |
| HRX | Re-checks of fixes. a092 (content and visual). e093, e096, e097, e102, e107 (content; visual of the changed blocks). note:airflow-connections (visual). shortcut:interview-revision (visual). shortcut:postgresql (the 3 HC items: content, and visual of the changed blocks). | fixers X5 and the lead |

Printed sources: each note's `sourcePath`.
- Lessons: from C's converter report, in `docs/dual-format/SOURCE_ISSUES.md:41-46`.
- Cheatsheet: 11 sections, 12 diagrams and 16 PGlite examples. It must cover the whole printed cheat sheet, and the PDF must print well.
