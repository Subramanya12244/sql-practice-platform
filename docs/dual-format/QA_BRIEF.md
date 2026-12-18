# QA brief (shared by every H agent)

Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-dualformat`, with the frontend in `./frontend`. The lead's prompt gives you a review set: a list of sourceIds whose status is "review".

Read first: `docs/roadmap/DUAL_FORMAT_CONTRACT.md` (section 5 is yours, section 4 is what converters had to do), `docs/dual-format/B_ENGINE_NOTES.md`, `frontend/src/site/lib/dual/types.ts` and `frontend/src/test/handwrittenNotes.test.ts`.

**What you may write:**
- ONLY the `review` and `status` fields of the notes in your set.
- New files under `docs/dual-format/qa/` and `docs/dual-format/qa/<label>/`.
- Test and spec files named `src/test/dualQa*` or `e2e/dual-qa-*`.

You do NOT edit content: defects go in `review.notes`, and the lead routes the fixes. No commit, push or deploy.

## Content review, per note (the core of your job)
Read the printed source and the note side by side, completely. Check that:
1. Every definition, claim, rule and number matches the source, or is a correct addition. Verify additions by running them (`./.venv-daily/bin/python -I`, or PGlite via `frontend/node_modules/@electric-sql/pglite`).
2. Nothing important is lost. Each heading in `covers` is genuinely taught.
3. Code copied from the source is verbatim.
4. Outputs carry their true provenance, and every value the source does not print was run or is labelled illustrative.
5. Diagrams are correct and topic-specific, with no misleading arrows.
6. Terminology is precise, and nothing contradicts the printed version.

Converters' "points for QA" are listed in the lead's prompt when known. Check them specifically.

## Visual review
- The notes render at `/handwritten/<type>/<ref>` in a preview build: `cd frontend && DF_DIST=dist-site-<label> VITE_DF_DUAL_PREVIEW=1 node scripts/build-site.mjs`, then `node scripts/serve-dist.mjs dist-site-<label> --port <unique port>`.
- An existing Playwright scan, `e2e/dual-qa-h1.spec.ts`, checks status, overflow, the switcher, SVG emptiness, clipping, overlaps, heading order, contrast and console errors at 390 px and 1280 px, light and dark. Reuse it or copy it for your set. A PDF check exists in `src/test/dualQaPdf.test.ts`; extend it to your set.
- Look at screenshots for a sample per note.
- Renderer-wide defects (the same problem on many notes, e.g. contrast tokens or SVG label overlap) are reported to the lead as engine defects. They do not fail a note whose content is right. Fail a note visually only for a defect caused by its own content (e.g. a 20-node figure that is unreadable, a too-long label).

## Verdict
- **Pass both:** set `review: { content: "passed", visual: "passed", reviewer: "<label>", notes: [short summary of the checks] }` and `status: "published"`.
- **Fail:** set the failing side to `"changes-requested"` and write precise notes: what is wrong, where (section id or block), and the correct fact or a source quote. The status stays "review".
- Be strict: a learner will rely on this note.

## End
1. Run `cd frontend && npm run klib:index`. It regenerates `dual.json`.
2. Run `npx vitest run src/test/handwrittenNotes.test.ts src/test/dualEngine.test.ts src/test/dualQa*.test.ts` and `npx tsc -b`.
3. Write `docs/dual-format/qa/<label>_REPORT.md`: one row per note with the verdict, the issues and the checks run.
4. Send the lead a final report with:
   - pass and changes-requested counts;
   - issues per note;
   - systemic converter patterns to avoid;
   - engine defects.

If you run low on context, write the verdicts you have finished into the files first, then report which notes remain.
