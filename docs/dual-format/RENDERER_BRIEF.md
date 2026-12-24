# Renderer hardening brief (owner, 2026-12-24)

Owner's brief for the renderer-hardening phase, saved verbatim in substance so agents can read it. The handwritten-content release (round DL) and the renderer-hardening release are separate concerns.

## Authorization (this phase)

Authorized: inspect the repository; read docs; modify renderer implementation and relevant tests; add technical documentation; run local tests; run browser automation **without screenshots**; run local PDF verification; investigate the uncommitted scroll changes; use subagents for independent workstreams; integrate completed changes into the current working tree.

Not authorized: commit, push, merge, rebase, deploy; create a branch or worktree; discard existing changes; modify HX4's active review files (d052, d059, e165, e167, e170, a161, a163, a169, e127, e128, e129, e132, e133, e137, e140) without coordination; modify original printed lesson content (`frontend/src/site/content/daily/days/*.md` and other printed sources); capture screenshots, screenshot baselines or screenshot diffs; paid APIs; production Supabase data; claiming Safari verification without Safari; claiming execution when only documentation was reviewed; marking unverified issues resolved; unrelated editor or curriculum changes.

## Phase A: reconnaissance

Read `docs/dual-format/PARKED.md`, `SOURCE_ISSUES.md`, the dual-format manifests, the markdown and rich-text renderers, diagram renderers, SVG utilities, callout components, syntax-highlighting config, code-font config, clipboard utilities, PDF generation and font embedding, existing renderer tests, the scroll-smoothness implementation, and publication-state logic.

Establish branch and working-tree state, uncommitted changes, files owned by other agents, renderer architecture and shared dependencies, the actual status of every renderer issue, whether the scroll fix shares files with other work, baseline test results, and actual resource counts and publication states. Do not overwrite or discard existing changes.

Inventory in `docs/dual-format/RENDERER_HARDENING.md`. Per issue: identifier, component, reproduction, root cause, affected resources, proposed correction, regression risk, test coverage, status, verification method. Do not mark issues fixed on assumptions or history.

## Phase B: renderer correctness

**B1. Re-audit PARKED.md items 1–9** (the "Open renderer defects (B2s list)"). For each: read it, inspect the implementation, reproduce where possible, run existing tests, identify partial fixes, add a targeted regression test, classify as Confirmed open / Partially fixed / Fixed and verified / Cannot reproduce / Blocked / Superseded. Update docs only after evidence.

**B2. Markdown inside diagrams, SVG tables and callouts.** Backticks and `**` appear literally in diagram labels, node sub-labels, SVG tables and now callout titles (~23 notes). Find whether these bypass the shared inline markdown parser. Test: `` Use `SELECT` to retrieve rows. ``, `**Important**`, `` Combine `JOIN` with **filter conditions**. `` plus mixed bold+code, nested emphasis, escaped backticks, literal asterisks, inline code with operators, long and multiline labels, Unicode, `&` and `<>`, empty labels, malformed markdown, HTML-sensitive characters, intentionally literal markdown examples. Expected: inline code gets semantic code styling; bold gets semantic emphasis; intended literal examples stay literal; no unsafe HTML; no clipping or broken layout; accessible text stays meaningful; diagrams keep structure and styling. Prefer one shared safe inline tokenizer (e.g. `text | code | strong{children}` tokens) adapted to the existing architecture; do not blindly strip characters; in SVG use structured text runs (tspans), not injected HTML. Regression tests: note rendering, diagram labels, SVG table cells, callout titles, mixed formatting, escaping, security, existing literal examples.

**B3. Operators exact.** `>=` shows as `≥`, `<>` as a diamond (font ligatures). Audit font ligature settings, syntax highlighting, editor styles, code blocks, inline code, SVG code labels, clipboard, PDF code, custom typography. Invariant: programming source text stays character-for-character identical through rendering, selection, copying and export. Test `WHERE quantity >= 10`, `WHERE status <> 'inactive'`, `WHERE amount <= 500`, `WHERE id != 10`, Python `if x >= 10:`, and intentionally authored math symbols. Verify source unchanged, DOM text correct, clipboard equals source, highlighting does not rewrite operators, no misleading font substitutions, ligatures off in code contexts (`font-variant-ligatures: none; font-feature-settings: "liga" 0, "calt" 0;`, scoped, after checking font compatibility), non-code math typography unaffected. Add automated source-vs-copied assertions.

**B4. PDF glyph coverage.** a103 contains `≪`; the PDF font lacks it (missing-glyph box). Audit PDF font family, embedding, subsetting, fallback, pipeline, encoding, measurement/wrapping, math-symbol coverage. Do not substitute characters. Evaluate a broader font, an embedded math fallback, per-glyph fallback, subsetting or config changes. Test ≪ ≫ ≤ ≥ ≠ ≈ ∞ ∑ ∈ ∉ ∪ ∩ → ← × ÷ and Greek letters used in resources. Verify no missing-glyph placeholders, correct text extraction, glyph presence by non-screenshot means, valid embedding, measured file-size impact, wrapping and pagination intact, code typography preserved. State plainly if pixel-level correctness cannot be established. No paid services.

## Phase C: regression matrix

Cover standard markdown, inline code, bold/italic, nesting, SQL, Python, math, SVG diagrams, SVG tables, callout titles and bodies, long content, mobile, printed notes, handwritten notes, PDF export, clipboard, Unicode, escaping, dark and light themes. Prefer unit tests, DOM assertions, structured SVG assertions, text extraction, computed-style assertions, accessibility checks, clipboard equality, PDF text and font inspection, and existing browser automation **without screenshot capture**. Where pixel appearance cannot be verified, document it and recommend a separately authorized manual review.

## Phase D: printed lesson corrections (plan only)

Do not modify printed lessons. Parse every `SOURCE_ISSUES.md` row; group by topic and lesson; find duplicates; classify (syntax error, incorrect output, incorrect explanation, missing condition, version-dependent, misleading example, terminology, formatting, unsupported claim); map each to original source, printed lesson, handwritten counterpart, expected correction; find conflicts between reports; produce a backlog with verification requirements. Write `docs/dual-format/PRINTED_SOURCE_CORRECTION_PLAN.md`.

## Phase E: scroll fix (inspect only)

Do not rebuild. Inspect the diff, root cause, scope, tests, listeners, scroll handlers, rAF scheduling, passive listeners, layout reads/writes, forced sync layouts, mobile, reduced motion, interaction with editor and library. Run relevant tests without overwriting. Measure where tooling permits (handler time, long tasks, frame durations, dropped frames, layout recalcs, memory, mobile and desktop); do not invent numbers. Write a deployment-readiness report (files, root cause, solution, tests run/passed, measurements, limitations, rollback). Stop before commit or deploy.

## Phase F: cross-browser and integration

Supabase: do not claim sync works from mocks or docs. Inspect auth flow, env config, RLS assumptions, progress sync, conflicts, retries, offline reconciliation, ownership, error reporting, duplicate writes, session expiry, privacy. Add or improve mocked integration tests. Real verification only in an explicitly authorized test environment; never expose credentials, touch production data, bypass RLS or create production records. Otherwise report unverified.

Firefox and Safari: inspect IndexedDB, service workers, clipboard, font loading, SVG, CSS layout, scroll, Web Workers, Pyodide, Monaco/CodeMirror, PDF generation, storage quotas. Run Firefox and Playwright WebKit tests if available. Distinguish Chromium, Firefox, Playwright WebKit and actual Safari; Playwright WebKit is not Safari.

## Phase G: technical claim register

`docs/dual-format/TECHNICAL_CLAIM_VERIFICATION.md` for DAX a130 a131 a136; Spark e163 e164 e165 e166 e167; browser int32 d063. Per claim: exact statement, resource, runtime version, documentation reference, reproduction code, expected, actual (if executed), environment, status (Executed and verified / Executed and contradicted / Documentation verified only / Version-dependent / Requires external runtime / Blocked / Requires source correction), qualifications, correction. Do not download large dependencies or set up infrastructure. For d063, identify exactly what integer type the claim concerns (JS Number, typed arrays, Wasm, WebGL, NumPy in Pyodide, database defaults, bitwise ops); flag ambiguity rather than guess.

## Phase H: agents

Suggested: Agent 1 markdown and callout renderer; Agent 2 SVG and diagram renderer; Agent 3 code fidelity and clipboard; Agent 4 PDF Unicode and fonts; Agent 5 issue and verification inventory. Main agent: baseline, architecture, scroll-fix inspection, shared interfaces, integration, cross-browser, regression, conflict resolution, final report. Non-overlapping file ownership. Record only real agent ids; never invent activity or token counts.

## Phase I: acceptance

Items 1–9 have evidence-based statuses; backticks and `**` render as intended in diagram labels, SVG tables and callout titles; literal examples intact; `>=` and `<>` stay themselves; clipboard preserves source; highlighting preserves source; PDF supports the required math symbols and a103 shows no missing-glyph box (subject to available verification); Unicode and renderer regression tests pass; published resources stay accessible; publication-state behaviour unchanged; nothing unpublished exposed; no paid services; no screenshots; tsc, lint, unit, integration and browser tests pass; performance regressions investigated; uncommitted work intact; printed corrections tracked separately; no unsupported claim marked verified; no unrelated editor or curriculum change.

## Phase J: final report

1 executive summary; 2 issue matrix (issue, previous, current, evidence, remaining action); 3 files changed (renderer, tests, fonts/PDF, docs, existing scroll changes, unrelated pre-existing changes; new vs pre-existing); 4 root causes; 5 test results with real counts and commands; 6 browser matrix (Chromium, Firefox, Playwright WebKit, actual Safari, mobile Chromium, actual mobile Safari); 7 limitations; 8 performance (measured only); 9 agent execution (real ids); 10 git status; 11 deployment recommendation for handwritten-content release, scroll fix, renderer hardening, printed corrections, cross-browser, Supabase (Ready / Conditionally ready / Not ready / Blocked / Awaiting approval).

Do not commit, push, merge or deploy. Await explicit approval.
