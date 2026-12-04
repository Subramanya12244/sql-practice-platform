# Phase 5, agent G1 (SQL hint content): notes

Scope: the 150 SQL questions. Result: every SQL question now has an authored level 1 (concept) and level 3 (structure) hint; the 17 authored level 4 hints that copied the solution are rewritten; 11 questions have specific pitfalls; Q191 has an authored level 2. No reference solution, expected output, validation or starter code was changed.

## Where the data lives (decision)

- SQL ladder (workspace) is built by `workspace/sources/sql.ts` from `public/data/q/<slug>.json` (L1 template, L2 watch-out + approach, L3 auto skeleton, L4 why + 3 pitfalls) and then overlaid by `content/workspace/enrichment/*.json` by hint level (`mergeEnrichment`). Enrichment never touches grading fields (`validation`, `starterCode`, `solution.code`).
- NEW authored data: `frontend/src/site/content/workspace/enrichment/sql-hints-g1.json` (107 items, hint-only: levels 1 and 3 for each; Q191 also level 2). It ships through the existing loader and `hintCorpus`, is validated by `enrichmentProblems` at merge time, and is pinned by the new test below. The 43 questions that already had full enrichment items were not given a second item (a duplicate id would silently override).
- Pitfalls live in `public/data/q/*.json` (`pitfalls`). The upstream markdown (sibling `northwind-sql-practice` repo, read by `scripts/build_public_data.py`) is not in this repo; re-running that build would overwrite the 11 edited files. Port the edits upstream before any regeneration.

## What changed (question number, field, old to new)

### Level 1 (concept) and level 3 (structure) added, 107 questions (all non-enriched SQL questions)
Old L1 = template "This question practises <concepts>" on all 107; old L3 = `solutionSkeleton` (SELECT list and literals blanked, everything else kept; token overlap with the solution 0.22 to 0.94). New L1 = a concept hint specific to the question's data and idea (1 to 2 sentences, no code); new L3 = clause-by-clause structure in prose (tables, join keys, what to compare), with named functions where the question needs them, never a whole statement, never a solution line.
- Hard (31): Q13, Q14, Q18, Q23, Q24, Q40, Q49, Q50, Q55, Q56, Q58, Q86, Q93, Q96, Q97, Q156, Q157, Q158, Q166, Q168, Q175, Q176, Q183, Q188, Q189, Q191, Q197, Q198, Q200, Q201, Q203
- Medium (42): Q7, Q9, Q10, Q16, Q17, Q19, Q21, Q27, Q31, Q32, Q33, Q34, Q37, Q39, Q44, Q45, Q46, Q48, Q52, Q53, Q54, Q57, Q62, Q82, Q83, Q84, Q85, Q151, Q155, Q162, Q164, Q165, Q172, Q173, Q174, Q179, Q181, Q186, Q187, Q190, Q195, Q196
- Easy (34): Q2, Q3, Q4, Q11, Q12, Q30, Q35, Q36, Q38, Q42, Q43, Q47, Q64, Q65, Q66, Q67, Q68, Q69, Q70, Q72, Q73, Q74, Q75, Q76, Q77, Q78, Q81, Q160, Q169, Q170, Q171, Q178, Q184, Q185
- Overlap >= 0.85 (the 15 in the audit): 8 of them were non-enriched and are fixed here (Q30, Q57, Q58, Q160, Q164, Q165, Q185, Q195); the other 7 are enriched questions that already carried an authored L3.
- Overlap 0.7 to 0.85: 43 non-enriched questions fixed here (Q2, Q3, Q4, Q7, Q9, Q10, Q11, Q12, Q13, Q16, Q17, Q19, Q21, Q27, Q32, Q33, Q34, Q35, Q36, Q38, Q47, Q50, Q52, Q54, Q55, Q62, Q69, Q70, Q72, Q76, Q81, Q93, Q156, Q166, Q168, Q174, Q184, Q186, Q187, Q189, Q190, Q191, Q201); the other 25 of the 76 already had authored L3.

### Level 4 rewritten (authored skeleton was a near-copy), 17 enriched questions, in `sql-bank-1.json` / `sql-bank-2.json`
Old: a code skeleton with `___` blanks whose ordered token pairs covered >= 80% of the solution (hintQuality "overlap" rule); Q79, Q80, Q159, Q177 were the solution minus one keyword. New: prose nudge (title "Detailed hint", no code fence) that adds a specific, verified point beyond level 3.
Q8, Q15, Q63, Q71, Q79, Q80, Q147, Q148, Q153, Q159, Q161, Q163, Q177, Q193, Q202, Q204, Q206 (Easy 8, Medium 6, Hard 3).

### Level 2 replaced, 1 question
Q191: base approach quoted all three statements (hintQuality "statement" leak). New: order of work in prose (add nullable, backfill with CASE, then NOT NULL and the two CHECKs).

### Pitfalls made specific, 11 questions (31 strings), `public/data/q/*.json`
The 7 repeated strings across 12 questions are gone (no pitfall string is shared by two questions any more; pinned by test).
- Q29 (p1), Q30 (p0, p1): the shared "NOT IN" and "out of stock" pitfalls. Q29 old text said stock "would live in a separate table if Northwind had one"; `products` has `units_in_stock`, so it now says that (verified in the schema). Q30 p1 is new: a test in `ON` keeps every product (verified, 77 rows). Q30 p0 reworded; Q29 p0 kept (Q28 keeps its own).
- Q48 (p2): "Forgetting COALESCE" duplicate of Q45's; Q45 keeps its text.
- Q71 to Q78 (3 or 4 each): the three cross-join pitfalls and the contact/company one were identical in 8 and 3 questions. Each question now names its own tables, columns and row count (9x8=72 in the Q71 L4, 77x3=231, 29x8=232, 91x29=2639, 9x3=27, 91x8=728, 77x9=693, 29x3=87), all computed on the Northwind data.

## Verification run (nothing unverified was written)
1. All 150 reference solutions executed on PGlite with `northwind.sql` (fresh database each; 0 errors; row counts and columns recorded). The existing `siteSqlQuestionIntegrity.test.ts` also passes.
2. New test `frontend/src/test/siteSqlHintContent.test.ts` (32 tests): ids exist, only the allowed levels, no id in another enrichment file; with the full items every one of the 150 questions has an authored L1 and L3; no hint holds the solution or any solution line (>= 25 chars); every backticked identifier or function in a hint appears in the reference solution or the schema; 1 to 3 sentences, not the template; no text reused across questions; L3 identifier overlap with the solution <= 0.6; merge leaves validation, starter code and solution unchanged and replaces exactly levels 1 and 3 (Q191 also 2); the 17 rewritten L4 pass `leakVerdict` and the identifier check; no pitfall is shared; data facts run on PGlite: cross join sizes (Q72 to Q78 reference rows equal the product of table counts, stated in the hint), Q52 and Q54 full joins have no NULL side, Q53 has one employee without orders and one order without an employee (101 rows), Q43 CONCAT gives a blank name not NULL for the order without employee, Q155 NTILE sizes 23/22/22/22, Q201 returns 89 of 91 customers, Q175 only some descriptions end in an "and" item, Q165 `TO_CHAR 'Day'` pads, Q86 plain UNION would collapse the labels, Q30 ON-clause claim, Q71 72 rows.
3. `siteHintQuality.test.ts` (Agent B): SQL leak violations 18 to 0, SQL duplicate violations 30 to 21, no SQL missing, order, short or generic. I ran `hint-quality-report.ts --shrink-baseline`: 27 stale entries removed (18 leak, 9 duplicate), all SQL; report regenerated; 0 outside baseline, 0 stale.
4. Existing tests run and passing: siteSweep, siteSanityAudit, siteSqlContent, siteSqlQuestionIntegrity, siteWorkspaceCoreSources, siteWorkspaceSqlAdapter, sitePractice, siteHintStages, siteHintQuality, siteWorkspaceEnrichment (25 Python-alternative tests are skipped when DAILY_PYTHON is not set; an earlier run of siteWorkspaceEnrichment plus the new test with the venv passed 125 of 125, before the L4 and pitfall edits, which touch no Python). `npx tsc --noEmit -p tsconfig.json` clean; eslint clean on the two test files.

## Existing test changed (intended change)
`frontend/src/test/siteWorkspaceEnrichment.test.ts`: `entries` now excludes `sql-hints-g1.json` (a hint-only file; its completeness rules would demand debugging notes and levels 2 and 4). Schema, no-duplicate-id and key checks still read that file; the new test pins it.

## Not fixed, and why
- 21 SQL level 2 duplicates remain in the baseline (Q11/Q162, Q31 to Q37, Q39, Q45, Q48, Q66, Q70, Q72 to Q78): a step line of the base `approach` text is shared by sibling questions with the same join pattern (for example the cross-join step in Q72 to Q78). Fixing means rewriting the approach (L2) of 21 questions in `public/data/q`; out of the brief's priorities, so left allowlisted.
- Level 2 (approach) and level 4 (why + first 3 pitfalls) of the 107 non-enriched questions are still the base text (checked by the quality gate: no leak, no short, no order violation). Not rewritten.
- 56 of the 107 questions had an auto skeleton with overlap below 0.7; they got an authored L3 anyway because L1 and L3 were written together.
- Learner-facing display: the legacy `HintLadder` builds its own steps from `approach`/`why`/`pitfalls`; it shows L1 and L3 authored text only if Agent B routes it through the staged hints (B's `hintStages`). Not verified by me.
- Not verified: rendered UI for the new text; an upstream rebuild of `public/data/q` (see above).

## Files
- new `frontend/src/site/content/workspace/enrichment/sql-hints-g1.json`
- new `frontend/src/test/siteSqlHintContent.test.ts`
- edited `frontend/src/site/content/workspace/enrichment/sql-bank-1.json`, `sql-bank-2.json` (17 L4 bodies and titles)
- edited `frontend/src/test/siteWorkspaceEnrichment.test.ts` (entries filter)
- edited `frontend/public/data/q/q29, q30, q48, q71 to q78 *.json` (pitfalls)
- shrunk `frontend/src/test/fixtures/hint-quality-baseline.json`, regenerated `docs/DATAFORGE_HINT_QUALITY_REPORT.md` (by B's script)
