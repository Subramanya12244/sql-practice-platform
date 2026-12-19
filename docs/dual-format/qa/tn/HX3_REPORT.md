# HX3 re-check: sql-note-01 fixes (round TN)

Verdict: all 4 notes pass on content (visual already passed) -> status "published", reviewer HX3.

- indexes: example retitled "Wrong order: the whole index is scanned", exact walkthrough, no "not an option on 16"; OD_BIG comment says the site's copy has 250. PGlite 0.5.10 (PostgreSQL 18.6) on the note's NW data: Index Scan using idx_orders_date_cust, `Index Searches: 1`, rows=20.
- primary-foreign-keys: lines 6 and 8 walkthroughs say tied/unsorted rows are in no guaranteed order.
- string-functions: line 2 walkthrough has the LIMIT 3 without ORDER BY caveat.
- temporary-tables: line 9 walkthrough has the no-ORDER BY caveat on id assignment and row order.
- Diff vs pre-fix copies: only the fix lines and review blocks differ.
- Evidence: qa/tn/sql-note-01-fix-static.json and -fix-pdf.json clean; DOM unchanged by text-only edits.
- Gate (before and after verdicts): handwrittenNotes.test.ts -t "note:(indexes|primary-foreign-keys|string-functions|temporary-tables)": 100 passed.
- Nit, not blocking: indexes line 101 table cell "rarely (PostgreSQL 18 skip scan, see Common mistakes)" still resolves, since the mistakes example discusses skip scan.
