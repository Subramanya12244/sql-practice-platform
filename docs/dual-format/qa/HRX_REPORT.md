# HRX report: re-check of fixed notes (2026-12-18)

Reviewer label: HRX. Preview: http://localhost:4500 (`dist-site-rv`, shared build). Checks: `e2e/dual-qa-hrx.spec.ts` (390 and 1280 px, light and dark, reduced motion; `qa/hrx-visual-desktop.json`, `qa/hrx-visual-mobile.json`: 0 problems on all 9 notes), `src/test/dualQaPdfHrx.test.ts` (`qa/hrx-pdf.json`: no missing headings, out-of-page text, overlaps or blank pages), `handwrittenNotes.test.ts -t` for the 9 ids (100 passed, 0 failed), screenshots in `qa/screens/HRX/`. Earlier review notes kept; HRX note appended. All 9 set to `published`.

| Note | Requested change | Fix verified | Content | Visual |
|---|---|---|---|---|
| day:a092 | AND row used B2/C2 against the lesson table; "rejected" vs "accepted but always FALSE" | AND row `=IF(AND(D2>=100, B2="North"), ...)`, OR row, Corrected formulas callout, compare and daily-review wording all consistent; `100<=B2<=200` is `(100<=B2)<=200`, a logical ranks above numbers, so FALSE | passed | passed (callout and compare shot at 390 px) |
| day:e093 | read-raw `n/a` row said "text in that chunk" | now `float64` with `NaN`, next chunk `int64`; re-run pandas 2.3.3: [nan, 2.0] float64, `oops` gives object | passed | passed |
| day:e096 | self-referencing `=B2*C2` in diagram | node and desc `=A2*B2`, same as Example 2 | passed | passed |
| day:e097 | caption said data ends at first Subtotal | caption says every Subtotal/Total/Source row is dropped, detail rows after are kept; matches Example 3 `is_note` / `body[~is_note]` | passed | passed |
| day:e102 | annotation on wrong line | annotation on line 4 (ORDERS generator; line 3 is STATUSES, checked by splitting SRC[1]) | passed | passed |
| day:e107 | 15.5 s worst case for five attempts; "five growing waits" | caption: 15.5 s is the sum of five ceilings; five attempts make four waits, at most 1+2+4+8 = 15 s (checked against `retry`, attempts 1-4); row says "five attempts with growing waits"; annotation text as requested | passed | passed |
| note:airflow-connections | variable name out of diamond sub; no mid-token split | diamond `2 env var set?`, sub `conn_id, upper case`; `AIRFLOW_CONN_WAREHOUSE` is in the flow caption. No token split at 390 px or PDF p2 | passed (kept) | passed |
| shortcut:interview-revision | habits diagram forward-only; GROUP BY moved | habits: grain, ask, build, pg, "Next question" pill, no return edge, no double-headed look at 390 px, 1280 px, PDF p9. Fan-out: `GROUP BY customer_id, 1 row each` in agg sub | passed (kept) | passed |
| shortcut:postgresql | 3 HC items | callout wording, title "Printed example: cast with ::", walk line 2 about FILTER portability; examples unchanged, 36 gate tests pass | passed | passed |

## Observations (do not fail notes)
- interview-revision fan-out at 390 px: the agg sub wraps after `customer_id`, so the comma starts the next line. No token split. Long skip edges one->ok and one->fan still run down the right edge (engine routing).
- e107 annotation `line: 16` reads "(five waits)" as requested; it describes the five ceilings summed, while the caption beside it explains four waits. Acceptable.
- Screenshot header overlay (sticky site header) appears in 390 px diagram captures: capture artifact, not a page defect.
