# TS4 converter report: sql-note-04 (round TN, 2026-12-19)

Converter TS4. All 13 notes are in `frontend/src/site/content/handwritten/note/<ref>.ts` with `author: "TS4"`, `status: "review"` and `review: { content: "pending", visual: "pending" }`. An earlier TS4 session wrote all 13 files. This resumed session did not rewrite them: it ran the gates, applied the lead's org-chart correction and the DROP rule, and did the end steps. Nothing was committed, pushed or deployed. No screenshots or image files were made, and no browser was opened.

## Gates (run 2026-12-19, after this session's edits)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<13 ids>) "`: **254 passed**, 0 failed. All 13 notes were already green before this session's edits.
- Static check: `TN_LABEL=sql-note-04 TN_IDS=note/... npx vitest run src/test/dualQaStaticTn.test.ts`: 14 passed. Output: `qa/tn/sql-note-04-static.json`. All 13 notes have 0 broken ids, 0 label lines over 24 characters and 0 crowded diagrams.
- `npx tsc -b`: clean (exit 0).
- Not run, as the protocol says: the full suite, `klib:index`, `dual:status`, preview builds and Playwright.

## Per note
Column key:
- **Drawn**: diagrams counted by the static check.
- **Visual**: transform, table, comparison, compare, steps and callout blocks.
- **Code kept**: source fences reproduced verbatim. "+n" are Mermaid or text pictures that were redrawn natively and listed in `omittedCode`.
- **Examples**: `example` blocks, all `run: "pglite"`, and the gate checks every output.
- **Omitted**: "Quick revision" in every note. It is carried over as the takeaways card.

| Note | Sections | Drawn | Visual | Code kept | Examples | Omitted |
|---|---|---|---|---|---|---|
| join-vs-subquery | 8 | 2 | 6 | 9/9 | 7 | Quick revision |
| left-join | 7 | 2 | 9 | 7/8 (+1) | 6 | Quick revision |
| multiple-joins | 7 | 2 | 4 | 6/8 (+2) | 6 | Quick revision |
| right-join | 7 | 3 | 9 | 5/6 (+1) | 3 | Quick revision |
| self-join | 8 | 2 | 8 | 7/8 (+1) | 6 | Quick revision |
| except | 8 | 2 | 8 | 8/9 (+1) | 8 | Quick revision |
| intersect | 8 | 2 | 7 | 7/8 (+1) | 7 | Quick revision |
| union-all | 7 | 2 | 9 | 4/5 (+1) | 6 | Quick revision |
| union | 8 | 2 | 6 | 7/8 (+1) | 7 | Quick revision |
| correlated-subqueries | 8 | 1 | 4 | 6/7 (+1) | 7 | Quick revision |
| exists-not-exists | 7 | 2 | 7 | 7/8 (+1) | 8 | Quick revision |
| in-not-in | 7 | 1 | 4 | 8/8 | 9 | Quick revision |
| scalar-subqueries | 8 | 1 | 3 | 6/7 (+1) | 8 | Quick revision |

Every `sourceHash` matches the current printed source.

## What changed this session
1. **Org chart (lead correction).** In the site data, Nancy Davolio (1) reports to Andrew Fuller (2). Only Fuller has `reports_to` NULL (`frontend/public/data/northwind.sql:719-722`). I loaded the whole `northwind.sql` into PGlite and re-ran every example whose code touches employees, managers or `reports_to`. The script is `/private/tmp/claude-501/s/368201077008/scratchpad/TS4/nwcheck.ts`.
   - **self-join**: the sample had 6 employees. `EMPH` now holds all 9 employees with Northwind's names, titles, hire dates and `reports_to` values. All 5 employee examples now give exactly the whole-Northwind output:
     - 9 manager rows;
     - Fuller 5 and Buchanan 3 direct reports;
     - the first 8 of 13 colleague pairs;
     - Davolio and Leverling hired before Fuller.
     The section 1 transform tables, its caption, the `reports_to` diagram (9 nodes, 8 edges, with Peacock, Callahan and Dodsworth added) and its description now match these results. Two outputNotes were updated, and one walkthrough line was added for `LIMIT 8` (13 pairs).
   - **right-join** "Order count per employee": the example now has its own setup, `EMPO`. It holds the 9 Northwind employees and all 100 orders (`order_id`, `employee_id`) copied from `northwind.sql`. The output now matches the whole data: Buchanan has 0 orders, Suyama 22, everyone else 11, and order 10347 has no employee. The old outputNote said "Fuller has no orders"; it is replaced.
   - **in-not-in**: in the sample, Fuller had no orders, but the site and the note's own callout say Buchanan has none. Sample order 10614 is now assigned to employee 2. The NULL-trap walkthrough now names Buchanan (5) and says that the site's NULL-employee order is 10347. Outputs did not change, and all 3 employee examples match whole Northwind.
   - **exists-not-exists** "Employees who manage someone" (Fuller, Buchanan) already matched whole Northwind. No change.
   - **correlated-subqueries** has no manager or employee query; its only mention is the printed bullet "Employees earning above their department's average". Its `SUBQ` sample already has Davolio reporting to 2. No change was needed. The same holds for `scalar-subqueries` and `exists-not-exists`.
2. **Sample-only employee examples.** These examples run on small Northwind-shaped samples and differ from the whole data:
   - intersect: 2, 4, 5;
   - except: 6;
   - union: 3, 5;
   - union-all: 2, 3, 4;
   - multiple-joins: 5, 6.
   None states a manager fact. Each now has its own `outputNote` that labels it as sample output. Where useful, the note gives the whole-Northwind result, computed in PGlite:
   - USA and UK;
   - shared products 15, 24, 29 and 56;
   - 20 products for employee 1 only;
   - counts 91, 29, 9 and 77;
   - a first row of USA with 13, 4 and 5.
   These examples were not rebuilt on full data, because that would rewrite large parts of the notes.
3. **DROP rule.** Every setup constant in all 13 notes now starts with `DROP TABLE IF EXISTS <every table it creates> CASCADE;`. The "Several rows, or none" example in scalar-subqueries creates a temp table, `attempts`, in its code. Its setup is now `${SUBQ}\nDROP TABLE IF EXISTS attempts;`.

## Source issues
- **`docs/dual-format/SOURCE_ISSUES.md:9` is wrong** (lead-owned, not edited). It says that employee 1 (Nancy) also has `reports_to` NULL in `northwind.sql`. The second UPDATE at lines 719-722 sets her to 2, so only Fuller is NULL.
- in-not-in: the printed note says that every employee has orders, so both NOT IN and NOT EXISTS counts are 0. On the site data both counts are 1, because Buchanan (5) has no orders. The note's callout already states this.
- correlated-subqueries: the printed note calls its window query "the same idea" as the max example. It actually repeats the above-average filter. The note's callout already states this.
- self-join: the printed text picture and statements agree with the site data. No issue.

## Points for QA
- self-join: check the 9-node `reports_to` flow diagram at 390 px; its labels are short. Also check the 9-row transform: two 9-row inputs and a 9-row output.
- right-join: the `EMPO` setup is long (100 order tuples, wrapped 8 per line). Check that the "Sample data" box stays readable.
- The sample-only examples in point 2 keep sample outputs on purpose. Check that each outputNote makes this clear.
- DROP prefixes: every setup now starts with `DROP TABLE IF EXISTS ... CASCADE`. On the site, setups run in a fresh database (`toVisualNote` caption), so this is harmless there.
- Walkthrough line numbers changed only in self-join example "Colleagues with the same manager…". The new line 6 is the code's `LIMIT 8` line.
