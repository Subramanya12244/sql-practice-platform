# Phase 4B, Agent S: shell and the rest of the site, rendered review

Scope: the shell (sidebar, header, drawer, footer, `theme-color`) and every route not owned by H (home), D (dashboard, `/learn`, `/daily`), Q (`/questions`, SQL and Python practice, `monacoTheme`) or L (`/projects-lab`). Code only; no editorial treatment; behaviour unchanged.

Final build screenshots (190 files, taken from the build of the final code, except the one change listed under "Not in the final build"): `SHOTS = /private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/s-shots3/`, named `<route>-<dark|light>-<d|t|m>.png` (d 1440x900, t 820x1180, m 390x844; light is paper). 30 routes x 2 themes x 3 sizes = 180 files, plus `ov-*` (overlays) and `viz-run-*`. Real system Chrome, `serviceWorkers: "block"`, private build of the worktree (`dist-s`, port 5516, built by a temporary copy of `build-site.mjs`, deleted afterwards). Welcome tour suppressed through `df.help.v1` except in the `ov-onboarding-*` shots. Reduced-motion on/off was not screenshotted (this stage adds no motion; see "Not verified").

The shell was also screenshotted from an earlier build of the same code (`s-shots/`, `s-shots2/`); the final set replaces them.

## What was built

**Shell** (`SiteLayout.tsx`, `AppSidebar.tsx`, `styles/nav.css`)
- Sidebar: no fill, no icons, no glass. Group heading is a mono numeral (`01` to `06`, generated content from `data-num`, so the button text stays "Learn"; alt-text `content` form keeps a screen reader from reading it), a label and a chevron between hairlines. The current page is a 2 px bone rule with a 4 px cut top end (`chamfer-tl chamfer-sm`) and bold text. The collapsed rail shows the numerals alone. H's landing-shell edit (collapsed by default on `/`, a stored choice wins) is kept as it was.
- Header: wordmark, breadcrumb, search, help, theme (plus the bell and the account menu, which are behaviour). Flat `bg-surface`, hairline, no blur. Search and the account button are chamfered controls with the strong edge. Sign in is `buttonClass("primary")` (bone on charcoal). The load bar is a flat ink line, no gradient. The account avatar is a square initial (no gradient).
- Drawer: same numerals, same 2 px rule on the current page (it is now a `NavLink`, so it also carries `aria-current`). Footer: 3 px rule, column headings as `-- 01 LEARN` schema eyebrows, mono copyright line. Skip link takes ink.
- All Phase 4 behaviour is untouched: route transition, drawer presence and Escape/focus restore, search dialog focus trap, `/` and Ctrl+K, `data-nav-group`/`data-active`/`aria-expanded` attribute order.
- `theme-color`: `#070b14` became `#11100f` (dark, the default) in `site.html`, the inline theme script sets `#f6f2ea` for paper before paint, and `applyResolvedTheme` (`contexts/ThemeContext.tsx`) keeps it in step with the in-app toggle. **Test change, theme-color only:** `siteBrandAssets.test.ts` line 168 now expects `#11100f` in `site.html` and `"#f6f2ea"` in the script. The manifest `theme_color`/`background_color`, favicon, apple-touch icon and the PNG icons were **not** regenerated (open owner decision, below).
- `nav.css` also sets `accent-color: ink` on checkboxes, radios, ranges (the browser blue showed on the Schema designer).

**Shared pieces added** (`components/Figure.tsx`, mine): `StatCard` (same props as `ui.tsx`'s, rendered as a figure on a rule, no box, no icon), `LinkRows` (ruled list of links with a mono key and the `(N rows)` footer), `QuestionRows` (question list as ruled rows: number gutter, title, topic, difficulty word, written "Solved"). `ui.tsx` is untouched.

**Routes**
- Settings: the stack of bordered cards is now numbered ruled sections (3 px rule, `-- 01` eyebrow and note on the left, controls on the right, stacked on a phone).
- Workspace landing: 2x2 equal cards became a ruled list of four starters with the domain in mono and `(4 starters)`.
- Achievements: the card grid, gradient level tile, icon tiles and 3-up achievement cards became a ruled sheet: level as a mono figure, streak and week as figures, daily and weekly missions as ruled rows, a 35-day calendar whose active days carry a tick, achievements as a ruled list (state written, XP and date in mono) ending `(N achievements)`. Levels use a glyph and a word, not a badge row.
- 404: reads as the failed query: error line, serif heading, a heavy rule, `(0 rows)`, one bone button.
- Auth and Account: the radial-gradient brand panel and bordered shell became a ruled two-column sheet (perks as ruled lines, no icons); Account sections are ruled, the stat tiles are figures, the avatar is a square bone initial.
- Index pages: Notes (3-up cards to ruled rows with status glyph, level and minutes), Scenarios, Patterns, Mind maps, Concept guides, Interview sets, Visual learning (`LinkRows`), Data engineering (tracks nav as ruled rows with progress and `(N tracks)`), Readiness (4 boxes to figures). Question lists on Topic, Guide, Community, Review, Readiness and Interview-set pages use `QuestionRows`.
- Stat boxes (`StatCard`) on Progress, Mistakes, Review, Performance, Assessments, Python assessment, Mock interview, Data profiler and Learning analytics are figures on rules.
- Mechanical sweep over 135 files (all labs, designers, visualizers, panels, help, workspace, admin): `rounded-xl/2xl/3xl/lg/md` removed from every file in scope (0 left; the count before was not recorded); text pills (`rounded-full px-2`) squared (3 `rounded-full` left, all status dots); every hand-rolled ember button or selected chip (`bg-accent` with white or on-accent text) became bone-on-charcoal with a 4 px chamfer; ember links became ink with an underline; ember icons became muted ink; icons beside headings removed; selected-state ember tints became `bg-surface-soft` with an ink border; `shadow-panel`, `shadow-glow`, `backdrop-blur` removed (0 left). `text-accent` went from about 240 uses to 2 (the XP total and the admin "edited" marker, both earned or changed state). `bg-accent` is down to progress fills, the active-day tick and the unseen-review count.
- Hard-coded colours: Stats lab, Business lab, Chart explorer and Git lab now use the series tokens (steel, danger, success, warn, info) as `rgb(var(--color-*))`, and the legends that named colours were reworded ("teal" to "green"); Git ref badges use ink, warn, success with surface text; the SQL visualizer clause tints use `*-dim` tokens (no Tailwind sky/violet/indigo/teal/amber left in my files); the project-completion banner lost its gradient and trophy tile (its canvas confetti is recoloured to ember, bone, steel, hot, warn, success).
- Visualizer group colours (`classic-motion.css`, `--cx-g0..5`): still six hues, re-toned from web blue, pink, violet, cyan to a warm-compatible set. Lowest contrast 4.4:1 (paper, soft surface), 5.4:1 (charcoal). Each is still paired with a number or label. `VizViewClassic` behaviour and test ids untouched.
- `ThemeToggle`: squared, and it marks no button as pressed until mount (the prerendered page cannot know the stored theme; before, a paper-theme visitor saw "Dark" pressed on Settings after hydration, wrong `aria-pressed`).
- The search dialog's selected row is a 2 px ink rule on a soft fill instead of an ember tint.

## Route notes (8-point checklist, section 12)

Points: 1 logo hidden still identifiable; 2 no `rounded-xl` card and no icon-in-tile; 3 no 3-up equal card row, no shared section layout; 4 ember only for earned or changed state; 5 non-colour cue and AA; 6 keyboard, touch, screen reader, nothing hover-only; 7 reduced motion complete, nothing loops; 8 budgets (entry growth, font shift, no horizontal scroll at 390).

| Route | What I saw (file prefix in SHOTS) | Result |
| --- | --- | --- |
| Settings `settings-*` | Four to five ruled numbered sections, serif title, mono eyebrows; the theme control marks the right button in both themes; at 390 the sections stack, the 3 px rules hold. | 1-8 pass |
| Achievements `achievements-*` | Level as a mono figure on a heavy rule, missions as ruled rows with `(5 missions)`, achievements as a ruled list; no gradient, no tile, calendar ticks. Ember appears only as the XP total and active-day ticks. | pass |
| Schema designer `schema-*` | Chamfered bone buttons, hairline panels, mono inputs, native checkboxes now ink (they were browser blue before the `accent-color` rule). The ER canvas dots are the react-flow default. | pass; canvas is not restyled |
| ETL builder `etl-*` | Bone Run, square palette buttons, hairline canvas; the default pipeline renders five small nodes with no edges until an example is loaded (same as the base build, react-flow `fitView`). | pass |
| DAG simulator `dag-*` | Same controls; tasks list with an ink selection (was ember tint). | pass |
| Workspace landing `wslanding-*` | Ruled starter list with `(4 starters)`. | pass |
| Workspace `workspace-*` | Bone Run, chamfered toolbar, hairline panels; the Monaco theme is still the old navy one (Q's file, see below). | pass for chrome |
| Query visualizer `viz-*`, `viz-run-*` | Square example chips, chamfered Visualize, stage panel with the group colours on the warm palette, fan-out and unmatched notices on `*-dim` tokens. Monaco keyword colours are Q's. | pass |
| Mock interview `mock-*` | Heading and ruled setup panel; the radio cards mark the chosen option with an ember border and ember tint (that is `RadioCard` in `ui.tsx`, A's file). | fail on point 4, not mine to change |
| Notes `notes-*` | Ruled rows (status glyph, title, level, minutes) with `(10 notes)` per category in place of 3-up cards. | pass |
| Career planner `career-*` | Boxed `Card`s remain (chamfered by `ui.tsx`), figures and ruled lists inside; the reminder and focus boxes are still two-up panels. Acceptable, flagged. | pass with note |
| Lesson page `lesson-*` (`/learn/aggregates`) | This route is D's (`LearnPages.tsx`); I reviewed the shell around it only. | n/a |
| Login `login-*` | Ruled two-column sheet, no gradient, one logo (the `brand.spec` rule). Accounts are disabled in this build, so only the disabled state renders. | pass |
| Admin `admin-*`, Account `account-*` | Accounts are disabled in a static build, so the admin and account pages render only their "not enabled" state. The real admin UI was restyled by the sweep and read in code, not seen. | not verified rendered |
| 404 `notfound-*` | Error line, serif heading, heavy rule, `(0 rows)`, bone button. The one console error is the 404 itself. | pass |
| Data profiler, Data quality, Readiness, Scenarios, Interview sets, Progress, Mistakes, Review, Flashcards, Patterns, Mind maps, Visual, Playground, Cheatsheet | Seen in all six variants (`profiler-*`, `dq-*`, `readiness-*`, `scenarios-*`, `interview-*`, `progress-*`, `mistakes-*`, `review-*`, `flash-*`, `patterns-*`, `mindmaps-*`, `visual-*`, `playground-*`, `cheat-*`); lists are ruled rows, stats are figures. Empty states keep the bare icon from `EmptyState` (A's). | pass |
| Overlays `ov-*` | Search dialog (`ov-search-*`), Help drawer (`ov-help-*`), welcome tour (`ov-onboarding-*`), mobile drawer with the numerals and the 2 px rule (`ov-drawer-*`), all in dark and paper. Escape, focus return and the focus trap behave as before. | pass |

Point 1 (logo hidden): the sidebar numerals and rule, the chamfered controls, the serif titles, the mono eyebrows and the `(N rows)` footers identify these pages without the mark. Point 2: zero `rounded-xl` classes in my files; no icon-in-tile (the achievements and account tiles are gone). Point 3: the index pages are rows, not grids; the remaining multi-column groupings are figures on rules or two-column sheets, not equal card rows (Career planner keeps two small `Card`s side by side, Admin analytics and Learning analytics keep 3- and 4-up grids of figures and small panels, and some labs keep 3-up control grids; I did not convert those, so point 3 is only partly met there). Point 5: every colour-coded value I touched has a word, glyph or shape; the Review history dots are circle (right) and square (wrong). Point 6 and 7: no new motion was added; focus rings are the global ink ring and chamfered elements drop their clip while focused.

## Checks run

- `tsc --noEmit -p tsconfig.json`: clean.
- `eslint` over all 145 files I changed: clean.
- Playwright against the private build (`E2E_BASE_URL=http://127.0.0.1:5516`, desktop and mobile Chromium, `ux-redesign`, `help-tours`, `brand`, `a11y-basics`): the navigation, search, profiler, visualizer, labs-without-sideways-scroll (up to `/learn`) and a11y structure tests pass. Failures, none caused by the shell: `brand.spec.ts` encoded the old blue mark (A's recolour); I updated it for the ember and bone mark (see below) and the 12 desktop tests pass. `help-tours.spec.ts:13` imports `/src/site/help/registry.ts`, which exists only on the Vite dev server (not in a built dist): not run here. `ux-redesign.spec.ts:59` and the `/dashboard` step of `:89` fail because `/dashboard` (D's) scrolls sideways: a `sr-only` table (`TABLE.sr-only`, right edge 1906 px) in the dashboard has no positioned ancestor. D must fix it.
- Full vitest run of the worktree (all agents' files together, machine busy with builds): 223 of 230 files pass, 9,315 tests pass, 8 fail, 10 skipped. Re-run alone: `siteHelpCore`, `siteSqlPracticeOriginalVisualizer`, `siteWorkspaceLinksPages`, `siteVisualEquivalencePython`, `siteWorkspaceDailyParity`, `siteHomeMotion` all pass (the first, third and last two timed out or raced under load). Still failing: `siteDashMotionUi.test.tsx` "RouteMap ... ticks are decorative" (D's route map, in flux). No failure is in a file I changed.
- Overflow at 390, 820 and 1440: `scrollWidth - clientWidth` is 0 on all 180 shots.

## Not in the final build

The Review page history dots (circle for correct, square for wrong, so they are not colour only) were changed after the last build; they are checked by tsc, eslint and the review tests, not by a screenshot. The shots show round dots in both colours there.

## Rejected and fixed during the review

- A first pass that left the group icons in the collapsed rail: replaced with numerals (the collapsed rail would otherwise keep the icon-in-tile look).
- Readiness: four equal boxed stats (first pass left them): now figures on rules.
- The Schema designer checkboxes in browser blue: `accent-color`.
- A Settings page that showed "Dark" pressed on a paper visit: `ThemeToggle` mount gate.
- The search dialog's ember selection: ink rule.

## Open items and owner decisions

Entry size (measured on the intermediate private build, not the final one, which was deleted before I sized it; every agent's work is in it): entry JS 3,725,837 B raw, 1,111,966 B gzip; entry CSS 192,881 B raw, 34,195 B gzip (Stage 1 reported 1,108,664 and 29,174 gzip). I cannot split the growth by agent; the shell adds no dependency; its own additions are `Figure.tsx`, the sidebar and header markup and a few dozen CSS rules (not sized separately). Font-shift CLS was not re-measured on my routes (the measuring script crashed under load); no horizontal scroll on 180 shots.

1. **Device icons**: favicon, apple-touch icon, manifest icons and manifest `theme_color` are still the blue brand. The `theme-color` meta is on the new surface values; the manifest is not. Owner decision.
2. **`ui.tsx` (A)**: `RadioCard` (selected = ember border and tint, ember focus ring via `has-[:focus-visible]:ring-accent`), `Accordion` (open = `border-accent/30`) and the switch (on = ember) still use ember for a selected or open state; `Badge tone="accent"` and `QuestionCard`'s "New" are ember. Visible on Mock interview and Settings. Needs A, or permission for me to edit `ui.tsx`.
3. **Monaco theme (Q, `monacoTheme.ts`)**: still navy on dark and white on paper, now the biggest off-palette surface on the workspace, visualizer and playground pages. Suggested values are in `PHASE4B_DESIGN_SYSTEM.md` section 10.
4. **`/dashboard` (D)** scrolls sideways at 1440 and 390 (see above); `components/dashboard/DashboardPanels.tsx` still has `rounded-xl` and ember buttons and was left to D.
5. `Skeleton` in `ui.tsx` still has a shimmer gradient (A).
6. The project-completion confetti is still a canvas particle burst (existing behaviour, recoloured). The brief lists particles as something to avoid; removing it changes behaviour, so it is the owner's call.
7. Admin and account pages with a real session, the Git/Stats/Business/Chart labs with their new series colours (contrast not measured), and Firefox and WebKit were not looked at.
