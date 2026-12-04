# DataForge hint quality report

Generated from the real content by `frontend/scripts/qa/hint-quality-report.ts`. Do not edit by hand. Regenerate:

```
cd frontend && npx vite-node scripts/qa/hint-quality-report.ts
```

Rules live in `frontend/src/site/lib/learning/hintQuality.ts`; the same code is the unit test (`frontend/src/test/siteHintQuality.test.ts`) and the gate against `frontend/src/test/fixtures/hint-quality-baseline.json`. The corpus is what a learner gets: converters in `workspace/sources/*` plus merged enrichment (`content/workspace/enrichment/*.json`, 227 items).

## 1. Corpus

| Domain | Items | With an authored hint (level 2 to 4) | Enriched by hand | Explanation present |
| --- | ---: | ---: | ---: | ---: |
| SQL | 150 | 150 | 150 | 150 |
| Python | 170 | 170 | 32 | 170 |
| Daily (guided) | 995 | 995 | 41 | 0 |

Daily: 810 independent exercises (651 runnable, 159 written) have no hints by policy; 64 guided written exercises are self-assessed and have no ladder. Not authored here; listed so the gap is visible.

## 2. Rule definitions and thresholds

| Rule | Definition |
| --- | --- |
| Q.leak | A hint at level 1 to 4 (stages 1 to 3) leaks when it contains the whole normalised solution; or quotes one solution statement of at least 20 normalised characters (SQL: a `;`-terminated statement, Python: a code line); or quotes at least 2 distinct solution lines of at least 10 characters; or its code (fences and inline code) repeats at least 80% of the solution's ordered token pairs (solutions with at least 4 pairs). |
| Q.duplicate | The same normalised hint (at least 25 characters), or the same prose line or bullet (at least 40 characters, code fences excluded), on more than one item, unless listed in `duplicateAllow` with a reason. |
| Q.missing | An item with an authored hint lacks stage 1 (level 1), stage 2 (level 2), stage 3 (level 3: the structure hint; level 4 refines it), stage 4 (reference solution) or the explanation (why the solution works). |
| Q.order | Stage 3 (levels 3 and 4 together) has fewer than 50% of the words of stage 2: the help got less specific. |
| Q.short | A level 2 to 4 hint has fewer words than the minimum for its difficulty (Easy 3, Medium 4, Hard 5). |
| Q.generic | A stage 1 hint is the converter's template ("This question practises ...") or a hint starts with a generic opener ("Think about", "Consider", "Use the", ...) and has fewer than 12 words. |

## 3. Stage coverage by domain and difficulty

Items lacking each stage (of items in the group). Stage 3 counts only when level 3 exists.

| Domain | Difficulty | Items | No stage 1 | No stage 2 | No stage 3 | No solution | No explanation |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SQL | Easy | 50 | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |
| SQL | Medium | 60 | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |
| SQL | Hard | 40 | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |
| Python | Easy | 58 | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |
| Python | Medium | 71 | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |
| Python | Hard | 41 | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) |
| Daily (guided) | Easy | 995 | 0 (0%) | 0 (0%) | 0 (0%) | 0 (0%) | 995 (100%) |

Daily guided exercises carry no difficulty; they are all labelled Easy by the converter.

## 4. Violations by domain, rule and difficulty

| Domain | Difficulty | Q.leak | Q.duplicate | Q.missing | Q.order | Q.short | Q.generic |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SQL | Easy | 0 | 7 | 0 | 0 | 0 | 0 |
| SQL | Medium | 0 | 9 | 0 | 0 | 0 | 0 |
| SQL | Hard | 0 | 0 | 0 | 0 | 0 | 0 |
| Python | Easy | 20 | 0 | 0 | 0 | 0 | 33 |
| Python | Medium | 7 | 0 | 0 | 0 | 0 | 64 |
| Python | Hard | 0 | 0 | 0 | 0 | 0 | 41 |
| Daily (guided) | Easy | 223 | 23 | 995 | 0 | 4 | 962 |

Total 2388 violations. Baseline allows 2388; not allowed (would fail the test): 0; stale baseline entries: 0.

## 5. Leaks (stage 1 to 3 hint gives the solution away)

### SQL (0)

None.

### Python (27)

| Key | Detail |
| --- | --- |
| `py:cart-line-total@L4` | stage 3, statement |
| `py:order-size-tier@L4` | stage 3, statement |
| `py:price-lookup-default@L4` | stage 3, statement |
| `py:sum-valid-payment-amounts@L4` | stage 3, statement |
| `py:format-sku-codes@L4` | stage 3, statement |
| `py:mask-customer-emails@L4` | stage 3, statement |
| `py:split-employee-names@L4` | stage 3, statement |
| `py:count-event-types@L4` | stage 3, statement |
| `py:dedupe-preserve-order@L4` | stage 3, lines |
| `py:first-repeated-order-id@L4` | stage 3, statement |
| `py:invert-dict@L4` | stage 3, statement |
| `py:merge-dicts-sum@L4` | stage 3, statement |
| `py:running-totals@L4` | stage 3, lines |
| `py:nested-get@L4` | stage 3, statement |
| `py:cast-record-schema@L4` | stage 3, statement |
| `py:sort-products-price-name@L4` | stage 3, statement |
| `py:safe-cast@L4` | stage 3, statement |
| `py:safe-divide@L4` | stage 3, statement |
| `py:group-and-aggregate@L4` | stage 3, lines |
| `py:count-calls-decorator@L4` | stage 3, statement |
| `py:deep-merge-dicts@L4` | stage 3, statement |
| `py:collect-field-errors@L4` | stage 3, statement |
| `py:custom-exception-hierarchy@L4` | stage 3, statement |
| `py:chunk-generator@L4` | stage 3, statement |
| `py:moving-average-generator@L4` | stage 3, statement |
| `py:memoize-decorator@L4` | stage 3, statement |
| `py:suppress-context-manager@L4` | stage 3, statement |

### Daily (guided) (223)

| Key | Detail |
| --- | --- |
| `daily:a091#g1@L4` | stage 3, statement |
| `daily:a092#g3@L4` | stage 3, statement |
| `daily:a095#g2@L4` | stage 3, statement |
| `daily:a095#g3@L4` | stage 3, statement |
| `daily:a101#g1@L4` | stage 3, statement |
| `daily:a102#g1@L4` | stage 3, statement |
| `daily:a104#g1@L4` | stage 3, statement |
| `daily:a104#g3@L4` | stage 3, statement |
| `daily:a104#g4@L4` | stage 3, statement |
| `daily:a105#g4@L4` | stage 3, statement |
| `daily:a106#g1@L4` | stage 3, statement |
| `daily:a106#g3@L4` | stage 3, statement |
| `daily:a106#g4@L4` | stage 3, statement |
| `daily:a107#g1@L4` | stage 3, statement |
| `daily:a107#g2@L2` | stage 2, statement |
| `daily:a107#g3@L4` | stage 3, statement |
| `daily:a112#g3@L3` | stage 3, statement |
| `daily:a129#g1@L3` | stage 3, statement |
| `daily:a133#g2@L4` | stage 3, statement |
| `daily:a142#g3@L4` | stage 3, statement |
| `daily:a159#g3@L4` | stage 3, statement |
| `daily:a161#g1@L3` | stage 3, statement |
| `daily:a162#g1@L4` | stage 3, statement |
| `daily:a162#g4@L3` | stage 3, statement |
| `daily:a165#g4@L4` | stage 3, statement |

... and 198 more (run the script with `--check` for the full list, or read the baseline).

## 6. Duplicates

Allowed with a reason: "`CROSS JOIN` with no `ON` clause to produce the Cartesian pr" (Seven sibling cross-join questions (q72 to q77 and one more) each list this as one step of their own approach; it is the definition of the technique they all teach, not a copied hint.).

### SQL (16)

| Key | Detail |
| --- | --- |
| `sql:q11-revenue-by-shipper@L2` | shared with 1 other item(s): "join shippers to orders on shipvia=shipperid" |
| `sql:q162-average-days-to-ship-per-shipper@L2` | shared with 1 other item(s): "join shippers to orders on shipvia=shipperid" |
| `sql:q31-customers-and-total-revenue@L2` | shared with 1 other item(s): "start from customers and left join to orders on customerid,preserving " |
| `sql:q33-customers-and-total-orders-shipped@L2` | shared with 1 other item(s): "start from customers and left join to orders on customerid,preserving " |
| `sql:q37-employees-and-total-revenue-generated@L2` | shared with 2 other item(s): "calculate discounted revenue per line item:unitprice quantity(1-discou" |
| `sql:q39-categories-and-total-revenue@L2` | shared with 2 other item(s): "calculate discounted revenue per line item:unitprice quantity(1-discou" |
| `sql:q32-customers-and-distinct-products-purchased@L2` | shared with 1 other item(s): "group by both contactname and customerid" |
| `sql:q34-employees-and-customers-served@L2` | shared with 1 other item(s): "start from employees and left join to orders on employeeid,preserving " |
| `sql:q35-categories-and-number-of-products@L2` | shared with 2 other item(s): "count returns 0(not null)for empty groups,so coalesce is not required" |
| `sql:q36-suppliers-and-number-of-products@L2` | shared with 2 other item(s): "count returns 0(not null)for empty groups,so coalesce is not required" |
| `sql:q45-customers-and-total-revenue-right-join@L2` | shared with 3 other item(s): "cast to numeric and round to 2 decimal places" |
| `sql:q48-suppliers-and-total-revenue@L2` | shared with 3 other item(s): "cast to numeric and round to 2 decimal places" |
| `sql:q66-customers-from-the-same-country@L2` | shared with 1 other item(s): "use c1.customerid<c2.customerid to drop self/duplicate pairs" |
| `sql:q70-customers-sharing-the-same-postal-code@L2` | shared with 1 other item(s): "use c1.customerid<c2.customerid to drop self/duplicate pairs" |
| `sql:q73-supplier-category-combinations@L2` | shared with 1 other item(s): "watch out:"supplier name" means the company(companyname),not the conta" |
| `sql:q78-supplier-shipper-combinations@L2` | shared with 1 other item(s): "watch out:"supplier name" means the company(companyname),not the conta" |

### Python (0)

None.

### Daily (guided) (23)

| Key | Detail |
| --- | --- |
| `daily:a099#g2@L3` | shared with 1 other item(s): "isin tests membership;~ negates it" |
| `daily:a170#g3@L2` | shared with 1 other item(s): "isin tests membership;~ negates it" |
| `daily:a103#g1@L3` | shared with 1 other item(s): "the result has.statistic and.pvalue" |
| `daily:d090#g3@L4` | shared with 1 other item(s): "the result has.statistic and.pvalue" |
| `daily:a108#g3@L4` | shared with 1 other item(s): "multiply by 100,round,sort descending" |
| `daily:a113#g3@L4` | shared with 1 other item(s): "multiply by 100,round,sort descending" |
| `daily:a117#g3@L4` | shared with 4 other item(s): "multiply by 100 and round to 1 decimal" |
| `daily:a147#g1@L4` | shared with 4 other item(s): "multiply by 100 and round to 1 decimal" |
| `daily:a149#g4@L4` | shared with 4 other item(s): "multiply by 100 and round to 1 decimal" |
| `daily:a151#g1@L4` | shared with 4 other item(s): "multiply by 100 and round to 1 decimal" |
| `daily:a156#g3@L4` | shared with 4 other item(s): "multiply by 100 and round to 1 decimal" |
| `daily:a163#g4@L2` | shared with 1 other item(s): "use a list comprehension over range(tries)" |
| `daily:e174#g2@L3` | shared with 1 other item(s): "use a list comprehension over range(tries)" |
| `daily:d075#g3@L2` | shared with 1 other item(s): "errors="coerce" turns unreadable values into nan" |
| `daily:e109#g2@L2` | shared with 1 other item(s): "errors="coerce" turns unreadable values into nan" |
| `daily:d075#g4@L2` | shared with 1 other item(s): "astype("category")converts a column" |
| `daily:d084#g2@L2` | shared with 1 other item(s): "astype("category")converts a column" |
| `daily:e131#g1@L3` | shared with 1 other item(s): "compare the sum with read" |
| `daily:e168#g4@L3` | shared with 1 other item(s): "compare the sum with read" |
| `daily:e147#g2@L4` | shared with 1 other item(s): "where p.productkey is null" |
| `daily:e148#g2@L4` | shared with 1 other item(s): "where p.productkey is null" |
| `daily:e157#g1@L4` | shared with 1 other item(s): "print(dag.levels())at the end" |
| `daily:e159#g1@L4` | shared with 1 other item(s): "print(dag.levels())at the end" |

## 7. Missing stages and explanations

| Domain | Stage 1 | Stage 2 | Stage 3 | Stage 4 | Explanation |
| --- | ---: | ---: | ---: | ---: | ---: |
| SQL | 0 | 0 | 0 | 0 | 0 |
| Python | 0 | 0 | 0 | 0 | 0 |
| Daily | 0 | 0 | 0 | 0 | 995 |

## 8. Generic and thin hints

| Domain | Template or generic opener | Too short for difficulty (Q.short) | Specificity drops (Q.order) |
| --- | ---: | ---: | ---: |
| SQL | 0 | 0 | 0 |
| Python | 138 | 0 | 0 |
| Daily | 962 | 4 | 0 |

## 9. Daily and Projects gaps

- Daily: 995 guided runnable exercises have exactly the authored hints shown above; stage 1 is the converter's topic line, there is no explanation field on any Daily exercise (the stage 4 explanation is empty), and the last hint often quotes solution code (section 5). 810 independent exercises have no hints by policy.
- Projects: 92 tasks in 12 projects (python 23, sql 38, checklist 7, decision 24). 61 have a stored solution, 0 have hints (the task model has no hint field), 0 Python tasks have an explanation, 24 decision tasks explain every option.
- Not authored here (policy and scope): Daily independent hints, Daily explanations, Project hints.

## 10. Work list for content (SQL and Python), hardest first

Items with at least one violation, Hard then Medium then Easy. Rules: L leak, D duplicate, M missing stage, O order, S short, G generic. Generic-only items are omitted (see section 8).

### SQL

| Item | Difficulty | Rules |
| --- | --- | --- |
| `sql:q162-average-days-to-ship-per-shipper` | Medium | D |
| `sql:q31-customers-and-total-revenue` | Medium | D |
| `sql:q32-customers-and-distinct-products-purchased` | Medium | D |
| `sql:q33-customers-and-total-orders-shipped` | Medium | D |
| `sql:q34-employees-and-customers-served` | Medium | D |
| `sql:q37-employees-and-total-revenue-generated` | Medium | D |
| `sql:q39-categories-and-total-revenue` | Medium | D |
| `sql:q45-customers-and-total-revenue-right-join` | Medium | D |
| `sql:q48-suppliers-and-total-revenue` | Medium | D |
| `sql:q11-revenue-by-shipper` | Easy | D |
| `sql:q35-categories-and-number-of-products` | Easy | D |
| `sql:q36-suppliers-and-number-of-products` | Easy | D |
| `sql:q66-customers-from-the-same-country` | Easy | D |
| `sql:q70-customers-sharing-the-same-postal-code` | Easy | D |
| `sql:q73-supplier-category-combinations` | Easy | D |
| `sql:q78-supplier-shipper-combinations` | Easy | D |

### Python

| Item | Difficulty | Rules |
| --- | --- | --- |
| `py:chunk-generator` | Medium | L |
| `py:collect-field-errors` | Medium | L |
| `py:custom-exception-hierarchy` | Medium | L |
| `py:deep-merge-dicts` | Medium | L |
| `py:memoize-decorator` | Medium | L |
| `py:moving-average-generator` | Medium | L |
| `py:suppress-context-manager` | Medium | L |
| `py:cart-line-total` | Easy | L |
| `py:cast-record-schema` | Easy | L |
| `py:count-calls-decorator` | Easy | L |
| `py:count-event-types` | Easy | L |
| `py:dedupe-preserve-order` | Easy | L |
| `py:first-repeated-order-id` | Easy | L |
| `py:format-sku-codes` | Easy | L |
| `py:group-and-aggregate` | Easy | L |
| `py:invert-dict` | Easy | L |
| `py:mask-customer-emails` | Easy | L |
| `py:merge-dicts-sum` | Easy | L |
| `py:nested-get` | Easy | L |
| `py:order-size-tier` | Easy | L |
| `py:price-lookup-default` | Easy | L |
| `py:running-totals` | Easy | L |
| `py:safe-cast` | Easy | L |
| `py:safe-divide` | Easy | L |
| `py:sort-products-price-name` | Easy | L |
| `py:split-employee-names` | Easy | L |
| `py:sum-valid-payment-amounts` | Easy | L |

## 11. Ladder shape sample

Staged ladder of `sql:q01-product-revenue` (as both help panels render it): level 1 = stage 1, level 2 = stage 2, level 3 = stage 3, level 4 = stage 3, level 5 = stage 4 (solution + explanation).

## 12. Accepted debt (what the baseline allows today)

The gate in `siteHintQuality.test.ts` is a ratchet, not a pass mark: a NEW violation fails, a stale baseline entry fails, and the baseline only shrinks. "The gate passes" therefore means "no violation outside the baseline". It does NOT mean the content meets contract rule 6 (a hint at stage 1 to 3 must not contain the answer); every entry below is a known breach that was accepted for Phase 5 and is listed so it stays visible.

| Rule | Baseline entries | SQL | Python | Daily | What it is |
| --- | ---: | ---: | ---: | ---: | --- |
| Q.leak | 250 | 0 | 27 | 223 | A stage 1 to 3 hint quotes or repeats the solution (Python level 4, which is stage 3; Daily guided last hints). |
| Q.generic | 1100 | 0 | 138 | 962 | A stage 1 hint is the converter's template or a thin generic opener (Daily guided and Python). |
| Q.duplicate | 39 | 16 | 0 | 23 | The same hint or prose line on more than one item. |
| Q.short | 4 | 0 | 0 | 4 | A hint under the minimum word count for its difficulty. |
| Q.missing | 1 | 0 | 0 | 1 | A required stage or the explanation is absent (Daily has no explanation field). |
| Q.order | 0 | 0 | 0 | 0 | Stage 3 is less specific than stage 2. |

Plan to shrink it (content owners; each step is verified by executing the item, never by editing the baseline by hand):

1. Leaks first, Python then Daily: rewrite the stage 3 hint of each listed item to the shape of the answer with blanks, then run `--shrink-baseline` to drop the entries that no longer occur. The work list in section 10 is ordered Hard, Medium, Easy.
2. Daily guided: add an explanation field and a stage 1 concept hint per exercise (the converter's topic line is what makes most generic entries), then shrink.
3. Duplicates: give each repeated hint item-specific wording, or add it to `duplicateAllow` with a reason when the repetition is correct.
4. Short hints and the one missing explanation: extend to the difficulty minimum.
5. A new item must not add an entry: `--check` fails on anything outside the baseline. Never run `--write-baseline` to make a failure go away.

Related data note (not a content rule): before Phase 5, a saved Python `SolveSession.hints` held a COUNT of hints opened; from Phase 5 it holds the highest ladder LEVEL, and level 1 (concept) is not help (`isHelpedLevel`). Historical Python solves that used exactly one hint therefore read as independent now. There is no migration, by decision: the old value cannot be told apart from a level, and changing history would be a guess.

