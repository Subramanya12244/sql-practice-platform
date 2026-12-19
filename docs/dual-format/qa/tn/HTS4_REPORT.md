# QA report: round TN, batch sql-note-04 (reviewer HTS4)

Reviewer label: HTS4. Date: 2026-12-19. Converter: TS4.

The review set was the 13 SQL theory notes in `frontend/src/site/content/handwritten/note/`: join-vs-subquery, left-join, multiple-joins, right-join, self-join, except, intersect, union-all, union, correlated-subqueries, exists-not-exists, in-not-in and scalar-subqueries.

**Result:**
- 9 notes are published: join-vs-subquery, multiple-joins, intersect, union-all, union, correlated-subqueries, exists-not-exists, in-not-in, scalar-subqueries.
- 4 notes have changes requested, all [minor]:
  - left-join: content;
  - right-join: content;
  - except: content;
  - self-join: visual.
- No [major] defect was found.

Verdicts and notes are in each note's `review` field (reviewer "HTS4"). Each note has a "Content:" line, a "Visual:" line when that side has a defect, and a shared "Checks:" line. Each defect line uses the form "section / block | wrong | right".

## Checks run

### Gates
- I ran `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(<13 refs>) "` before review and again after writing the verdicts. Both runs: 254 passed, 0 failed. The gate re-runs every `pglite` example output.
- I ran `TN_LABEL=sql-note-04 TN_IDS=note/... npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 28 passed.
  - `qa/tn/sql-note-04-static.json`: 0 broken ids, 0 long label lines and 0 crowded diagrams in all 13 notes.
  - `qa/tn/sql-note-04-pdf.json`: 0 missing headings, 0 missing code lines, 0 out-of-page text, 0 overlaps and 0 blank pages in all 13 notes.
- DOM scan by the lead (`sql-note-04-visual-desktop.json` and `-visual-mobile.json`, 26 entries each): bad [] in both. Every entry has status 200, 0 overflow, no empty, clipped or overlapping SVG, one h1 with no heading skips, no contrast hits and no console errors. The scan (10:10 UTC) ran after the last note edit (about 10:00 UTC).

### Content
- I read each printed source (`content/notes/{joins,set-operators,subqueries}/<ref>.md`) next to its note, in full.
- Whole-data verification: I loaded the whole `frontend/public/data/northwind.sql` into PGlite 0.5.10 (PostgreSQL 18.6), including the UPDATE at lines 719-722, and re-ran every site-data claim (scratch `nw.mjs`, `q1.sql` to `q8.sql`). Results:
  - Employees: only Fuller has `reports_to` NULL (Nancy reports to 2, so `SOURCE_ISSUES.md:9` is wrong). Fuller has 5 direct reports and Buchanan 3. There are 13 same-manager pairs. Davolio and Leverling were hired before Fuller.
  - The right-join `EMPO` setup matches the 100 `northwind.sql` orders, compared tuple by tuple. Order counts: Buchanan 0, Suyama 22, every other employee 11. Order 10347 has a NULL employee.
  - Customers without orders: FISSA and PARIS. Products never ordered: 9 and 17. Countries: 21 customer, 16 supplier, 12 shared, 9 customer-only, 4 supplier-only.
  - Employee 1 minus employee 4: 20 products. Products both sold: 15, 24, 29 and 56. Countries with both an employee and a customer: USA and UK.
  - Record counts: 91, 29, 9 and 77. First pivot row: USA with 13, 4 and 5.
  - Category 1 average: 37.98. Overall average: 28.87, and product 9 costs 97.00.
  - The unfixed `NOT IN` returns 0 rows. The safe forms: `not_in_safe` = `not_exists` = 1.
- The sample-only examples carry sample `outputNote`s: intersect 2, 4, 5; except 6; union 3, 5; union-all 2, 3, 4; multiple-joins 5, 6. Every whole-Northwind figure they quote is correct.
- Every setup starts with `DROP TABLE IF EXISTS … CASCADE`. The scalar-subqueries "Several rows, or none" setup also drops `attempts`.
- I hand-recomputed the sample arithmetic: 19.5, 359.875, 86.63, 49.94, 102.87, 5/3, and the `EXCEPT ALL`/`INTERSECT ALL` copy counts. All are correct. I also checked the walkthrough line references against their code lines.
- Printed-source issues are corrected and labelled:
  - in-not-in: the callout says Buchanan has no orders.
  - correlated-subqueries: a margin explains the printed "same idea" slip.

### Visual
- I read every diagram spec for edge direction, labels and tone. I read `lib/vnotes/diagrams/flow.ts` to see how a flow is ranked into layers and how back edges are drawn.

## Per note

| Note | Content | Visual | Status | Defects |
|---|---|---|---|---|
| join-vs-subquery | passed | passed | published | none |
| left-join | changes-requested [minor] | passed | review | left-join.ts:113, walkthrough lines 5-6: "the printed query shows 5 rows", but the output has 4. Replace with "Lowest counts first; `LIMIT 5` allows up to 5 rows, and the sample has only 4 customers." |
| multiple-joins | passed | passed | published | none |
| right-join | changes-requested [minor] | passed | review | right-join.ts:160-172 and :200-212. Two sample examples ("Units sold per product", "Revenue per customer with chained right joins") have no outputNote. They sit next to an example labelled as site data. Add sample outputNotes; the exact text is in the note. |
| self-join | passed | changes-requested [minor] | review | self-join.ts:106-115: the `reports_to` diagram does not show the hierarchy. Reverse the edges to manager-to-report, without labels, and update the caption; exact text in the note. |
| except | changes-requested [minor] | passed | review | except.ts:109, outputNote: "7 customers, 6 orders" should be "7 customers, 7 orders". |
| intersect | passed | passed | published | none |
| union-all | passed | passed | published | none |
| union | passed | passed | published | none |
| correlated-subqueries | passed | passed | published | none |
| exists-not-exists | passed | passed | published | none |
| in-not-in | passed | passed | published | none |
| scalar-subqueries | passed | passed | published | none |

### Why the self-join diagram fails
- Every edge goes from a node listed later to one listed earlier, for example d→f and s→b.
- `flow.ts` ranks nodes over forward edges only. So all 9 nodes get rank 0 and sit in one layer, which wraps into about 3 rows at 390 px.
- 6 or 7 of the 8 edges, all labelled "reports_to", become loops around the outside or cross a node in between.
- The DOM scan does not flag this: it checks text and label overlap, not the layout.
- The fix keeps the node order. Fuller becomes layer 0, his 5 direct reports layer 1 and Buchanan's 3 reports layer 2.

## Converter patterns to avoid
- A note that runs one example on the site data and its neighbours on a small sample should label every sample example. Otherwise the reader assumes the neighbours use the site data too.
- In a flow diagram, list the nodes in edge order (source before target). Back edges collapse the layering.
- Counts written in outputNotes ("N customers, M orders") must match the setup.

## Engine defects and limitations
- No new engine defect.
- No screenshots were taken. The following are judged from text evidence only:
  - edge routing and density (self-join, ER diagram in multiple-joins);
  - the readability of the long `EMPO` "Sample data" box in right-join, about 22 lines. The DOM scan shows 0 overflow at 390 px.
- `docs/dual-format/SOURCE_ISSUES.md:9` (lead-owned) should say that only Fuller has `reports_to` NULL.
