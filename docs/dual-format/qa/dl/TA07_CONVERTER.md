# TA07 converter report: daily-analyst-07 (round DL)

Converter TA07, 2026-12-23. Batch `daily-analyst-07`: `day:a144` to `day:a151` (analytics). Reviewer: HTA07.
Files: `frontend/src/site/content/handwritten/day/a144.ts` ... `a151.ts` (all new; no earlier files existed). Every note ends `status: "review"`, `review: { content: "pending", visual: "pending" }`, `author: "TA07"`.
Reference days: `day/a108.ts`, `day/a110.ts`. Scratch (generator templates, runners, example scripts): `/private/tmp/claude-501/s/368201077008/scratchpad/TA07/`.

## Method
- Every printed `sql run` block re-run on the site Northwind (`public/data/northwind.sql`) in PGlite, and every `python run` block re-run with `./.venv-daily/bin/python -I` (pandas 2.3.3, numpy 2.5.5): **all 34 printed outputs identical**. Captions say "Output shown in the lesson (re-run here: identical)".
- All source fenced blocks are copied verbatim (inserted from the source file by script, not retyped), including output blocks as `text` code. No `omittedCode`.
- New examples run in the gate (cpython / pglite); outputs pasted from real runs. Inputs taken from a lesson's printed output are labelled as such.
- "Key takeaways" is the takeaways card on every day (listed in `omitted` with that reason); every other heading is covered by a section.

## Per day
| Day | Sections | Drawn | Visual blocks | Code kept | New examples | Omitted |
|---|---|---|---|---|---|---|
| a144 revenue drivers, PVM, YoY, seasonality | 15 | 7 | 13 | 10/10 | pglite (LAG offset with a missing quarter vs same-quarter join), cpython (mix effect per product) | Key takeaways |
| a145 RFM | 15 | 7 | 13 | 10/10 | cpython (qcut ties error vs rank first) | Key takeaways |
| a146 retention and churn | 15 | 5 | 12 | 9/9 | cpython (3% monthly = 30.6% yearly; 1/churn 6% vs 5%) | Key takeaways |
| a147 funnels | 15 | 5 | 10 | 10/10 | cpython (0.7^5; blended conversion vs mobile share) | Key takeaways |
| a148 attribution, ROI, uplift | 15 | 4 | 13 | 9/9 | cpython (same rates, n=1000 vs 10000: interval spans 0 or not) | Key takeaways |
| a149 pricing and mix | 16 | 6 | 12 | 12/12 | cpython (arc vs log-log elasticity on Example 3 units), cpython (Example 5 gross profit 10400 to 9600) | Key takeaways |
| a150 inventory | 15 | 4 | 12 | 10/10 | cpython (turnover / days of inventory / cover), pglite (cover with NULLIF on zero demand) | Key takeaways |
| a151 financial variance | 15 | 5 | 11 | 10/10 | cpython (markup to margin and back) | Key takeaways |

## Gates (real runs)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a(14[4-9]|15[01])"`: 70 passed, 0 failed.
- `TN_LABEL=daily-analyst-07 TN_IDS=day/a144,...,day/a151 npx vitest run src/test/dualQaStaticTn.test.ts`: 9 passed; `qa/tn/daily-analyst-07-static.json`: every day `broken: []`, `longLines: []`, `crowded: []`.
- `npx tsc -b`: exit 0, no errors.

## Source issues (verified; corrected in the sheet and labelled "Source correction" or a margin note)
1. **a144 Example 2** says the quarter with the highest revenue "changes each year". Printed numbers: Q3 led in 1996 (19,336) and 1997 (17,802); only 1998 moved to Q4 (18,477). Conclusion (no stable seasonal pattern) still holds.
2. **a144 Example 3** says the extra units went to B, "which is cheaper than the earlier average price of 20". B's price is 20, equal to the average, so it contributes 0 to mix; mix −50 = C (40, above average) −5 units (−100) + A (10, below average) −5 units (+50). Verified by the added cpython example.
3. **a149 Example 1** says discounted lines sold "about 21 or 22" units per line. From its own output the 5% tier sold 20.0 (1,000 / 50); 10% and 15% tiers 21.6; full price 19.2.
4. Minor, noted not corrected: **a147** "a funnel with five steps of 70 percent each converts only 17 percent": true for five step conversions (0.7^5 = 16.8%); a five-step funnel has four conversions (0.7^4 ≈ 24%). Margin note added. **a146** Example 2 (7.1 months) and Example 3 (7.9 months) use different exposure windows (months 0 to 10 = 1,629 customer-months vs through month 11 = 1,800); margin note added, verified by re-running. **a148 Example 4** says "Margin is again 40 percent", but Example 3 has no margin (Example 2's search/display used 0.40); wording only, not carried over. **a150 Example 3** "roughly doubles" safety stock 18 to 32 (1.8x); kept as "nearly doubles".

## Points for QA
- a144: the PGlite LAG example puts the window in a CTE because a `WHERE` in the same SELECT would run before `LAG` (walkthrough says so).
- a145 `qcut` example prints only the part of the pandas error before the first colon (`Bin edges must be unique`).
- a148 uplift example uses Example 3's printed rates (4.88%, 4.15%) as illustrative inputs at two sizes; labelled in the walkthrough.
- a149 dataframe "units per line" column is computed from the printed output (units / lines), said in its caption.
- Diagrams with `provenance: "real"` use only printed output values: a144 revenue bridge, a147 Example 1 funnel and 1997 fulfilment funnel, a148 uplift interval, a151 profit bridge.
- Visual review limitation: no screenshots taken (owner rule); diagram correctness checked from the specs only.

## Not converted
None. All 8 days converted.
