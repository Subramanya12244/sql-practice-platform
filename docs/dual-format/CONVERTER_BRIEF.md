# Converter brief (shared by every C/D/E/F agent)

Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-dualformat`, with the frontend in `./frontend`. The lead's prompt gives you a batch: a list of sourceIds. Some may already exist from an interrupted agent.

## Read first
1. `docs/roadmap/DUAL_FORMAT_CONTRACT.md`. Section 4 is your rulebook. Restrictions:
   - No commit, push or deploy.
   - Write ONLY `frontend/src/site/content/handwritten/<type>/<ref>.ts` files of your batch.
2. `frontend/src/site/lib/dual/types.ts`, `frontend/src/test/handwrittenNotes.test.ts` (the gates) and `frontend/src/test/dualSources.ts` (how headings and code are parsed).
3. `lib/klib/types.ts` (KlibBlock, DiagramSpec, ConceptExample) and `lib/vnotes/types.ts` (every block type). Two gotchas:
   - Margin tones exclude "tip".
   - DiagramSpec `conceptmap` ignores groups. Use `architecture` when you need group frames.
4. The two reference files the lead names for your family. Match their depth, structure and conventions.

## Resuming
For each sourceId in your batch, check whether its file exists. If it does, run its gate. A green file is done; skip it. A red or incomplete file must be fixed or finished. Then convert the missing ones.

## Per source
1. Read the whole printed source. Hash it: `shasum -a 1 <file> | cut -c1-12`.
2. Re-teach it visually, with diagrams specific to each idea (contract 4.5). Every `##`/`###` heading must be genuinely taught, or listed in `omitted` with a precise reason.
3. Source code is verbatim, at least half of it and preferably all teaching blocks. Annotate code rather than rewrite it.
   - Mermaid: redraw it natively and list it in `omittedCode`.
   - "Quick revision": make it the `takeaways` card and list the heading in `omitted` with that reason.
4. New code goes in an `example` block, executed one of these ways:
   - `run: "cpython"` with `./.venv-daily/bin/python -I`, real pasted output;
   - `run: "pglite"` with a self-contained setup;
   - `run: "none"` with an `outputNote`.
5. Provenance:
   - Never present illustrative output as executed.
   - Source outputs are labelled with their true provenance, e.g. "Output shown in the lesson", "as printed in the guide, not re-run here", "illustrative".
   - Any value you add that the source does not print must be computed by running it, or labelled illustrative.
   - Use `provenance: "real"` only for printed or executed values.
6. If the printed source is factually wrong when you verify it, do not copy the error. State the verified behaviour, and report it as a source issue.
7. Set `author` to your label, `status: "review"`, and `review: { content: "pending", visual: "pending" }`.
8. Run `cd frontend && npx vitest run src/test/handwrittenNotes.test.ts -t "<sourceId>"` until green.
9. **Self-check before moving on.** QA found this pattern repeatedly. For every diagram, read each edge and check that its direction and order match the real control or data flow. Check that each node's label says what the code returns (e.g. `x in d` gives `True`, not the value). For every walkthrough or annotation, check that the line numbers point at the line they describe. Never reuse a source function name for a different function. Keep SVG labels short, about 24 characters or fewer per line; long labels clip on phones.

## Scratch and efficiency
- Use a private folder: `/private/tmp/claude-501/s/438849142833/scratchpad/<label>/`.
- Earlier agents' generator scripts may exist under `/private/tmp/claude-501/s/043377805808/scratchpad/` (`d1/`, `d2/`, `c1g01/`). Copy and adapt them if useful.
- Run targeted tests, not the full suite, until the end.

## At the end
1. Run the full `npx vitest run src/test/handwrittenNotes.test.ts` and `npx tsc -b`. Both must pass for your files. Report other agents' failures; do not fix them.
2. Send a concise final report:
   - a table per source: sections, drawn diagrams, visual blocks, code kept/total, new examples, omitted;
   - source issues;
   - choices QA should check;
   - anything not converted.

If you run low on context, finish the current file cleanly and report which sources remain.

### Self-check addendum (2026-12-16, from QA P2)
- **Walkthrough line references in `example` blocks.** Count lines from line 1 of the `code` string exactly as rendered, and check every `lines: [a, b]` against that numbering. Two converters were off by one.
- **Edge labels on a chain.** When the source states one property for a whole chain (for example "less control, less ops"), do not split it across edges so that each edge seems to carry only part of it. Put it in the title or caption, or repeat it on every edge.
