# H1 QA report (partial)

Status: 11 of 19 notes have verdicts. The Daily lessons d001-d008 are still being reviewed by two helper agents, which write each verdict into its day file. The end steps (`npm run klib:index`, the vitest set, `npx tsc -b`) have not run yet.

Visual evidence comes from the earlier H1 scan: `h1-visual-mobile.json`, `h1-visual-desktop.json`, `h1-pdf.json` and `screens/`. Contrast, clipping and overlap flags are engine defects and do not fail a note.

| Note | Content | Visual | Issues | Checks run |
|---|---|---|---|---|
| note:python-api-integration | passed | passed | none | Side-by-side read; code blocks 0,1 verbatim; examples 2,3,5 run in cpython and match; Mermaid redrawn with the same 5 nodes and edges; takeaways = Quick revision (6/6) |
| note:python-collections | changes-requested | passed | (1) `inside` hash-lookup flow: `"ALFKI" in totals` returns `True`, not `180.0`. (2) `counter-defaultdict` trace caption says "five lines"; the loop is 3 lines | 4 cpython examples run and match; Mermaid redrawn; takeaways 5/5 |
| note:python-comprehensions | passed | passed | none | Syntax and examples verbatim; added examples run and match; takeaways 6/6 |
| note:python-conditionals | passed | passed | none | Truthiness additions run and match; Mermaid redrawn; takeaways 5/5 |
| note:python-csv-json | passed | passed | none | 4 examples run (CSV `\r\n` checked byte for byte); json.dumps TypeError additions run; takeaways 6/6 |
| note:python-database-connectivity | changes-requested | passed | (1) `mistakes` "Why the comma matters" walkthrough line refs are off by one: [13,14] should be [14,15] and [15,15] should be [16,16]. (2) `examples` state diagram: the success edge leaves `ins1`; it should leave `ins2` | 4 cpython examples run and match; takeaways 6/6 |
| note:python-etl-pipelines | passed | passed | none | 3 examples run; the stderr table is real (logging.basicConfig writes to stderr); no temp path appears in the output; Mermaid has 8 nodes and 7 edges |
| note:python-exceptions | changes-requested | passed | (1) `how-it-works` flow puts propagation before `finally`; `finally` runs first, then the exception is re-raised. (2) the sequence diagram reuses `parse_amount()`, which contradicts the printed function; rename it (e.g. `to_float()`) | 6 cpython examples run and match; takeaways verbatim |
| note:python-file-handling | passed | passed | none | 4 examples run; tempfile examples verbatim; no temp path in the output; byte-count and decode-error additions run |
| note:python-functions | passed | passed | none | 5 examples run; mutable-default trace checked against `__defaults__` |
| note:python-fundamentals | passed | passed | none | 4 examples run; `-7 // 2 = -4` and `round(2.675, 2) = 2.67` run |
| day:d001 | passed | passed | none | Side-by-side read; all code/output blocks verbatim, labelled as printed output; Example 3 trace matches the printed output; no scan flags |
| day:d002 | passed | passed | none (illustrative values `cost`/`24.50` and 5/7 are labelled in captions and agree with the lesson) | Code/output verbatim; Example 2 trace matches; the overlap and contrast flags are engine defects |
| day:d003 | passed | passed | none | floor/round/ceil/int table (2.1, 2.9, 2.5, 7.9) is captioned "follows the lesson's rules", not shown as executed; all 16 values run in CPython and match; added pair-rule example runs and matches; 98765 s and 18.3 checks run |
| day:d004 | passed | passed | nit: the immutability diagram desc says `name = name.upper()`, its edge says `word = word.upper()` | Added slice values ([::2] pto, [2:100] thon, etc.) and TypeError/IndexError cases run; code/output verbatim |
| day:d005 to day:d008 | pending | pending | review in progress (helpers) | - |

## Engine defects
- SVG label overlaps: python-api-integration ("pipeline" x "upsert rows", mobile), python-functions ("ConnectionError: try" x "3rd call", web and PDF p5), d002 ("same value, two labels" x "later: price").
- Clipped array label in python-collections ("items (list = dynamic array)", mobile).
- Contrast: code annotation icons (#b4500e on #f0eee7, 4.41:1) in python-comprehensions and python-conditionals; margin notes in python-csv-json; the output-note icon in python-etl-pipelines; `.hw-gutter` in d002 and d004.
- PDF: python-file-handling has a blank last page (p10).

## Converter patterns
Diagram labels and annotation line refs drift away from the code they describe: a wrong node meaning, the wrong flow order, line numbers off by one, a reused function name. Converters should check every edge and every line ref against the code.
