# H5r QA report

Reviewer: H5r (replaces H5, which was cut off before writing anything). Review set: 16 Daily lessons, d009-d014 and d016-d025 (d009-d017 by F2, d018-d025 by F5). Date: 2026-12-16.

**Result: 8 passed and published, 8 changes-requested.**
- Published: d009, d011, d012, d013, d016, d020, d021, d023.
- Changes requested: d010, d014, d017, d018, d019, d022, d024, d025.

Each verdict, with defect notes in the form "section / block | wrong | right", is in the note's `review` field.

## Checks run
- **Content.** Each note was read side by side with its printed lesson (`content/daily/days/<id>.md`), every line. Checks:
  - code fences verbatim;
  - every annotation, walkthrough and trace line ref counted against its code;
  - every diagram edge checked for direction and order (CONVERTER_BRIEF rule 9).
  - Doubtful values were re-run in CPython 3.14.6 (`.venv-daily/bin/python -I`; the venv is at the worktree root, not in `frontend/`).
  - All 16 source hashes match. The gate test passes for all 16 (196 tests; examples executed).
- **Visual.** `e2e/dual-qa-h5r.spec.ts` (copy of the H3 scan) ran on the preview build `dist-site-h5r` (`VITE_DF_DUAL_PREVIEW=1`, port 4395).
  - Coverage: 390 px and 1280 px, light and dark, reduced motion.
  - Result: `bad: []` in both `h5r-visual-desktop.json` and `h5r-visual-mobile.json`. That means status 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, and axe contrast clean.
  - The desktop run was flaky once, on a Playwright trace-file ENOENT, not on a check. The retry passed.
  - Every diagram was screenshotted to `screens/H5r/` (302 PNGs). Long-label figures were inspected: d011, d018, d025. The renderer wraps long node labels, subs and transform ops, so none clip at 390 px. Long labels (over 24 characters) are therefore not failed on their own.
- **PDF.** `src/test/dualQaPdfH5r.test.ts` ran through the real pipeline. 16/16 pass: every heading is present, with no out-of-page text and no overlaps (`h5r-pdf.json`). The one finding is a blank page 3 in d021.

## Verdicts
| Note | Content | Visual | Issues |
|---|---|---|---|
| day:d009 | passed | passed | Nits: `s.remove(x)` row is marked "bad"; "(same)" cell in the `s.update` row |
| day:d010 | changes-requested | passed | "Operations by key" row `customer["city"]`: the Key missing cell says `KeyError: 'phone'`; it should say `KeyError: 'city'` |
| day:d011 | passed | passed | Nit: the Example 6 op is pseudo-code |
| day:d012 | passed | passed | Nits: "continue after the block" wording; the loop-else empty path is not drawn; trace step line pins |
| day:d013 | passed | passed | Nits: no not-found exit in the break flow; walkthrough [3, 8] spans the `best_wrong` lines |
| day:d014 | changes-requested | passed | (1) "lines after a return never run" sits on the main-work node. (2) The line-3 annotation describes `def`, not `return result`. (3) The Example 6 edge order_total -> size_label should go via main |
| day:d016 | passed | passed | none |
| day:d017 | changes-requested | passed | The key=len(words) diagram goes early -> error and skips sorted. It should be early -> sorted -> error, because sorted calls the int |
| day:d018 | changes-requested | passed | Example 5 line-10 annotation "two `for`s plus an `if`: the limit of readable" contradicts the lesson ("a signal to use a loop") |
| day:d019 | changes-requested | passed | Example 4 transform op `counts[level] += 1` raises KeyError on `{}`. Use the lesson's `counts.get(level, 0) + 1` |
| day:d020 | passed | passed | Nits: the one-line op is invalid Python; "set converted to text" |
| day:d021 | passed | passed | Nit: the caller sub contradicts the dashed "if caught here" edge. PDF p3 is blank (engine) |
| day:d022 | changes-requested | passed | The import diagram stores the module in sys.modules after running its code. CPython stores it first, then runs the code |
| day:d023 | passed | passed | The note is right; the printed lesson's line 13 swaps the US and day-first readings (source issue) |
| day:d024 | changes-requested | passed | Encapsulation flow edge getter -> `_balance` is labelled "returns _balance". Reverse it, or relabel it "reads" |
| day:d025 | changes-requested | changes-requested | (1) Example 6 annotations are off by one: 19 should be 20, 20 should be 21, 29 should be 30, and 27 fits 28 better. (2) The "Hooks Python calls for you" grid has 3 column titles but 2 cells per row, so the headers render misaligned and the last column is empty |

## Source issues (printed lessons; for the lead)
- **d017:** "`lambda x: print(x); x` → SyntaxError". At module level, CPython 3.14 gives `NameError: name 'x' is not defined`.
- **d023 line 13:** the two readings of 03/04/2026 are swapped.
- **d024 Example 5:** the prose names the property `is_overdrawn`; the code defines `is_empty`.
- **d025 revision task:** `sorted([Reading("a",3.0), Reading("b",1.0)])[0].sensor` gives `a`, not `b`, for a plain `order=True` dataclass.

## Engine defects (do not fail notes)
- **ComparisonGrid** (`components/klib/sheet/parts.tsx:183,193`): the label column has no header, and nothing checks that `cells.length === columns.length`. The gate should catch the d025 mismatch.
- **PDF:** d021 has a blank page 3.
- **Transform ops:** they are wrapped into flat lines, so Python indentation is lost (e.g. d011 Example 6).
- **Test bench:** `tsc -b` currently fails in `src/test/dualRenderFixes.test.ts` (lines 182-183: `PdfOptions.includeSpoilers` missing, `Content` cast). That file was being edited by another agent at 15:34 and is not in H5r's scope.

## Converter patterns to avoid
- Diagram edges that skip the real caller: the return goes to main, which then calls the next function (d014, d017).
- Edges that reverse data flow (d024) or misorder internal steps (d022).
- Annotation line refs that are off by one (d025).
- Shorthand ops that contradict the lesson's deliberate pattern (d019).
- Comparison grids whose column count does not match their cells (d025).
- Error messages that name the wrong key (d010).

## End steps
`npm run klib:index` was run three times, last at the end of this review. The dual.json entries for all 16 H5r notes are correct.

The `dualEngine` check "dual.json matches the note files" still fails, but only because converters kept writing new review notes during the run (d031, a115, a116, e112, e114, guide:union-vs-union-all, guide:window-functions). Re-run `npm run klib:index` once those converters finish.

Test results:
- `handwrittenNotes.test.ts`: passes.
- `dualQaPdfH5r.test.ts`: passes.
- `npx tsc -b`: fails only in `dualRenderFixes.test.ts`, which belongs to another agent.
