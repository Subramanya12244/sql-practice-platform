# HX9 re-check (round PR, pattern fixes)

Verdict: all 4 passed, status published, reviewer HX9.

- anti-join: diff = mistakes item 2, takeaway 3, review block only. PGlite 0.5.10 (PG 18.6), whole northwind.sql: `WHERE od.quantity > 10` returns 0 rows; in `ON` returns 6, 9, 17, 46. `od.product_id IS NULL` gives Hash Right Anti Join; `od.order_id IS NULL` and `od.quantity IS NULL` give Hash Right Join + Filter.
- customers-without-orders: diff = comparison cell, performance item 2, review block only. NOT EXISTS gives Hash Anti Join; `o.order_id IS NULL` gives Hash Right Join + Filter; `o.customer_id IS NULL` gives Hash Anti Join. Nit (not blocking): the opening "As printed, both main forms run as a hash anti-join" reads oddly before the correction; HTP2 text kept verbatim.
- hierarchical-queries: diff = error quote, review block only. Reproduced: `recursive query "org" column 5 has type character varying(50) in non-recursive term but type character varying overall`.
- latest-record-per-group: diff = Portable? cell, review block only. Correct (LATERAL standard; LIMIT not; FETCH FIRST 1 ROW ONLY is).
- Lead evidence (fix-static, fix-pdf, fix-visual-desktop, fix-visual-mobile): clean. Gate (pattern 4 slugs): 64 passed, before and after edits.
