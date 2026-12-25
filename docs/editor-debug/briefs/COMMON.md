# Rules for every Debug Studio workstream agent

- Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-ed-integrate` (branch `feature/editor-integrate`). Work only here. No new branch/worktree. **Do not commit, push, merge or deploy.** No screenshots.
- Read first: `docs/editor-debug/ARCHITECTURE.md`, `docs/editor-debug/REPOSITORY_BASELINE.md`, `frontend/src/site/lib/debug/types.ts`, `frontend/src/site/lib/debug/session.ts`, `frontend/src/site/lib/editor/api.ts`.
- Edit only the files your brief owns (ARCHITECTURE.md §Workstreams). Other agents are editing other files in this same worktree right now. If you need a contract change in `types.ts` / `api.ts`, do not edit it: describe the change in your final report.
- Search narrowly (Grep/Glob with a path inside `frontend/src`). Do not re-read files you already read.
- Tests: from `frontend/`, run targeted files: `npx vitest run src/test/<file>`. Do not run the full suite. Run `npx tsc -b` once near the end (takes ~3 min; errors in files you do not own are someone else's work in progress; report, do not fix). `npm run lint` at the end (eslint src).
- Never claim a result you did not run. Report real failures.
- Entry bundle must not grow: new modules are reached only through dynamic `import()` from a click, or sit inside already-lazy chunks.
- New localStorage keys must be registered in `frontend/src/site/lib/localData.ts` LOCAL_KEYS (avoid new keys if possible).
- Honesty: never fabricate intermediate data; label SQL stages as logical inspection checkpoints and Python stepping as replay of a recorded run.
- Comments: match the repo's style (a short doc comment per module/function explaining why). Write in plain English.
- Final report (your last message): under 400 words: files changed with one line each, tests added + real pass/fail counts, tsc/lint result, limitations, any contract change you need.

## Phase 2 additions (agents E1–E9)

- Nine agents work at once in this worktree. Stay inside your owned files (your brief + ARCHITECTURE.md §Workbench). The lead pre-wired the shared hooks so you should not need to edit `CmEditor.tsx`, `attach.ts`, `DebugStudio.tsx`, `PracticePanel.tsx` or `PythonWorkspace.tsx` unless your brief owns them.
- Machine load is high: run only your own targeted vitest files; Playwright with `--workers=1`, only your spec, on your own dev server port (`npm run dev:site -- --port <yours> --strictPort` in the background; kill it when done; `E2E_BASE_URL=http://localhost:<yours>`). Ports: E1 5201, E2 5202, E3 5203, E4 5204, E5 5205, E6 5206, E7 5207, E8 5208, E9 5209.
- **UI quality bar** (the owner asked for good UI):
  - Read `docs/DATAFORGE_BRAND_IDENTITY.md` §4, §6, §7 and `docs/DATAFORGE_MOTION_SYSTEM.md` (skim). Reuse `frontend/src/site/components/ui.tsx` primitives (`buttonClass`, etc.), the Tailwind tokens used around `PracticePanel` (`surface-*`, `ink-*`, accent), `lucide-react` icons, and the components the Debug Studio already uses (`components/debug/panels.tsx`). Never hard-code hex colours: Theme Studio custom themes and light/dark must both work.
  - Clear hierarchy: one primary action per panel, quiet secondary actions, consistent 4/8 px spacing, `tabular-nums` for counts, NULL rendered as a muted italic `NULL` chip, types as small muted labels, long values truncated with a title/expand.
  - Every panel has loading, empty, error and "unsupported" states written in plain words.
  - Accessibility: keyboard reachable, visible focus, `aria-label`s, `aria-live="polite"` for status changes, roles for lists/tabs/trees, contrast ≥ 4.5:1 via tokens, `prefers-reduced-motion` respected, touch targets ≥ 44 px on coarse pointers, no hover-only information.
  - Responsive: works at 390 px wide without horizontal page overflow; prefer tabs/sheets over stacked panels on phones.
  - No screenshots: assert layout with Playwright (bounding boxes, `scrollWidth <= clientWidth`, visibility) and axe (`@axe-core/playwright`).
