# D audit: visualizer and interaction design

Stage 1, read-only. Agent D. Worktree `sql-practice-platform-sqlnext`, branch `sqlviz/next-gen`, base `262eab0`. Nothing was edited except this file. Nothing was committed.

Scope: the SQL Practice visualizer UI. That means `VizViewClassic`, `components/visual/classic/*`, `Playback`, `MotionToggle`, `RowFlowClassic`, `ExplainPanel`, `QueryCompare`, `SetOpView`, `QueryDiagram`, `PlanTree`, the question page's visualize panel, `classic-ui.css` and `classic-motion.css`. It also covers how Theme Studio and Motion Studio reach these, and the design direction for the stage-2 pieces.

All paths below are under `frontend/src/site/` unless they start with `frontend/` or `docs/`.

## 0. Method and evidence

| What | How |
| --- | --- |
| History | Read `docs/SQL_PRACTICE_ORIGINAL_VISUALIZER_RESTORATION.md`, `docs/SQL_VISUALIZER_ORIGINAL_ARCHITECTURE.md`, `docs/SQL_VISUALIZER_UPGRADE_CONTRACT.md` and `docs/roadmap/PHASE4B_DESIGN_SYSTEM.md`. |
| Code | Read every file in scope in full, except `RowFlowClassic.tsx`. I read its header, tone table, card view, timing and the JSX of the controls (lines 1-140 and 300-414). The rest of it I only searched. |
| Live site | Read-only and anonymous. Chrome (`channel: "chrome"`) through Playwright, from `frontend/`. Scripts: `frontend/.tmp-sD-viz.mjs` (full matrix) and `frontend/.tmp-sD-stage.mjs` (scrolled captures of the board, the explanation and the tables). Both were deleted afterwards. Route: `/questions/q01-product-revenue`. For each query the script did these steps: set the Monaco model, press Run All, open "Visualize query", press "Visualize my latest query", wait for `rowflow-identity`, then click every rail step. At each step it recorded the step's text and took screenshots. It also opened the Structure, Flow diagram and Execution plan tabs. |
| Viewports and themes | 1440 x 900 and 390 x 844 (DPR 2). Light and dark. Each page loads in light (`sqlp.theme`). I switched to dark by toggling `html.dark` / `html.light`, which is what `lib/theme/apply.ts:70-71` does for the Original preset. Monaco is themed from JS, so in the dark screenshots the **editor** stays light. That is an artefact of the method, not a site defect. |
| Output | Screenshots and JSON reports: `/private/tmp/claude-501/s/043377805808/scratchpad/sD/`. Names: `<query>-<width>-<theme>-step<N>.png`, `<query>-<width>-<theme>-tab-<Tab>.png`, `stage-<query>-<width>-<theme>-step<N>-<region>.png`, `report-*.json`, `stagereport-*.json`. |

The five queries (Northwind on the live site; the live dataset has 100 orders, 91 customers, 77 products):

- **cte3**: `WITH order_totals AS (... orders JOIN order_details GROUP BY ...), customer_revenue AS (... FROM order_totals GROUP BY customer_id), top_customers AS (SELECT ... FROM customer_revenue WHERE revenue > (SELECT AVG(revenue) FROM customer_revenue)) SELECT c.company_name, c.country, t.revenue FROM top_customers t JOIN customers c ON ... ORDER BY t.revenue DESC`. The first run used `WHERE revenue > 20000` and gave 0 rows on the live data. The matrix shots at 1440 are of that run. The 390 shots and the `stage-cte3-*` shots use the AVG version (30 rows).
- **correlated**: `SELECT p.product_name, p.category_id, p.unit_price FROM products p WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id) ORDER BY p.category_id, p.unit_price DESC` (27 rows).
- **nestedIn**: customers `WHERE customer_id IN (SELECT ... FROM orders WHERE order_id IN (SELECT ... FROM order_details WHERE product_id IN (SELECT product_id FROM products WHERE category_id = 1)))`, ORDER BY company_name (30 rows).
- **window**: `COUNT(o.order_id)`, `RANK() OVER (PARTITION BY c.country ORDER BY COUNT(o.order_id) DESC)`, `SUM(COUNT(o.order_id)) OVER (PARTITION BY c.country ORDER BY COUNT(...) DESC ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`, from customers LEFT JOIN orders, GROUP BY country and company, ORDER BY (91 rows). Also **window2**, a plain window query on products with no GROUP BY: `RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC)` and `AVG(unit_price) OVER (PARTITION BY category_id)`.
- **unionAll**: German customers `UNION ALL` German suppliers, `ORDER BY name` (14 rows).

## 1. The current visualizer, mapped

### 1.1 Host and layout (top to bottom, Logical steps tab)

`pages/QuestionPage.tsx:304-336` (`Panel id="visualize"`) contains these, in order:

1. `ClassicStaleNotice`.
2. The "Visualize my latest query" and "Show my last successful run" buttons.
3. `<VizViewClassic key={viz.sql} sql onClause onDone>`.
4. `ExplainPanel`.

`onClause` goes to `highlightInEditor` (`lib/vizHistory.ts:65-84`). That function finds the visualized text inside the editor with `indexOf` and decorates a **single** range with `viz-clause-highlight`.

`VizViewClassic.tsx:208-285` renders, in order:

| # | Region | Code | Test id / role |
| --- | --- | --- | --- |
| 1 | Volatile banner, query error banner | `:210-221` | `classic-query-error` |
| 2 | Five tabs: Logical steps, Flow diagram, Relationships, Structure, Execution plan | `:222-229` | `role="tab"` |
| 3 | Head: "Logical order" note, provenance badge, Reset, Animations select | `:252-261` | `classic-reset` |
| 4 | Floating step bar, shown when the player scrolls away | `:262`, `ClassicStepBar.tsx` | `classic-step-bar` |
| 5 | Query text with the active clause `<mark>` | `:263`, `ClassicSql.tsx` | `classic-sql` |
| 6 | Step rail (FROM → WHERE → ...) | `:264`, `ClassicStepRail.tsx` | `classic-step-rail`, `ol[aria-label=Stages]` |
| 7 | Player: restart, previous, play/pause, next, speed, live text, progress, slider | `:265`, `ClassicPlayer.tsx` | group "Playback controls", `classic-progress`, `classic-live` |
| 8 | Stage grid: board + set-op view / explanation / tables | `:266-276` | `rowflow`, `classic-explain`, `classic-tables` |
| 9 | Final result | `:277-282` | `.vizc-final` |

The stage grid has one column below a 40rem container width. From 40rem up it has two columns, with the explanation sticky on the right (`classic-ui.css:17-23, 51-56`). On the 1440 page the visualize pane is about 510 px wide (screenshots), so learners on a desktop always get the **one-column** layout.

### 1.2 Timeline, rail, step bar and controls

- **One playback state.** `usePlayback(count)` (`visual/Playback.tsx:6-15`) is a reducer plus a `setTimeout` tick of `frameDelay(speed)` = `1400 / speed` ms (`lib/visual/playback.ts:10,38`). Speeds are `0.5, 1, 2, 4` (`playback.ts:7`). `useClassicStep` (`classic/useClassicStep.ts:32-46`) turns the index into the single `ClassicStep` (`lib/visual/classic/contract.ts:46-58`). Every region carries `data-step-index`.
- **Rail.** One button per `viz.stages[i]`, labelled from the teach card (`VizViewClassic.tsx:176`). Steps before the current one are `bg-accent-dim`, the current one is `chamfer chamfer-sm bg-ink text-surface`, the rest are `bg-surface-soft` (`ClassicStepRail.tsx:13`). The rail wraps and never scrolls (`classic-ui.css:7-11`). It is **flat**: one level, top-level clauses only.
- **Player.** `ClassicPlayer.tsx:69-105` holds the buttons, the speed `<select>`, the `role=status` live text "Step n of m · label" and a segmented progress bar. The fill is ember (`classic-motion.css:93`), with ticks at step boundaries and an invisible range input over it. Keys (Space, arrows, Home, End) work anywhere in the visualizer root, except in editors, inputs and board cards (`ClassicPlayer.tsx:30-59`).
- **Step bar.** A second view of the same playback. It is absolutely placed and moved by script under the edge that scrolls (`ClassicStepBar.tsx:49-74`). It has a 0.625rem radius and a shadow (`classic-ui.css:82-83`).
- **Board.** `RowFlowClassic` draws lanes and cards from `ClassicStep.frame`. These are the moves:
  - join curves in group colours;
  - kept and removed lanes with a true/false/NULL verdict;
  - group buckets;
  - aggregate collapse;
  - sort deltas (▲n ▼n);
  - window gathering.
  It has Replay, Before and After (`RowFlowClassic.tsx:224-229`), an inspector (`classic-inspect`) and a legend. Its identity line reads "real (ctid)" or "trace (matched by content)". Under reduced motion it shows static Before and After boards (`:249-252`). The animation duration is `clamp(250, frameDelay(speed) * 0.5, 900)` ms (`:339`).
- **Tables.** `ClassicTables` puts the counts chips first ("in N", "out N", "n removed (p%)"). Then come the input, output, other and removed snapshots in a `repeat(auto-fit, minmax(17rem, 1fr))` grid, the join detail and the "Query used for this step" `<details>` (`ClassicTables.tsx:64-90`). `ClassicTable` has these properties (`ClassicTable.tsx:23-87`):
  - capped at 20 rows;
  - sticky header and first column;
  - numbers right-aligned in tabular figures;
  - an italic `NULL` marker;
  - a sideways-scroll fade and hint.
  Rows cannot be expanded. Long values are cut at `max-w-[14rem] truncate` with a `title`.
- **Explanation.** `ClassicExplain` shows four questions (`ClassicExplain.tsx:15-43`) and a notes list with a warn-coloured rule.
- **Other tabs.**
  - Flow diagram and Relationships: `QueryDiagram.tsx`, React Flow `@xyflow/react`, lazy, 520 px and 480 px fixed height (`:110, :180`).
  - Structure: inline lists, plus a mermaid CTE flow rendered through `Markdown` (`VizViewClassic.tsx:287-331`).
  - Execution plan: `PlanTree` indented list, plus a confirm()-gated EXPLAIN ANALYZE (`:333-345`, `PlanTree.tsx`).

### 1.3 What already works and must be kept

- One playback reducer and one derived step. Every region agrees through `data-step-index`, and `sql-practice-visualizer-qa.spec.ts` (`readSync`) checks it. The keyboard rules are good.
- The SQL `<mark>` scrolls inside its own box, never the page (`ClassicSql.tsx:35-45`). Editor sync works for top-level clauses: the live run shows Monaco highlighting FROM, WHERE and ORDER BY at the matching step (`correlated-1440-light-step1.png`, `-step2.png`).
- Real-data honesty. These are visible on every step:
  - "Executed / Parsed" badge;
  - "20 rows of 77 enter ... the other 57 are counted, not drawn";
  - identity line;
  - "Query used for this step".
- Reduced motion shows the same information with nothing moving.
- Container queries: the visualizer follows its pane, not the window. There was no horizontal page scroll in any of the 10 runs (`hscroll: false` in both reports).
- The join detail grid (left, right, matching pairs, unmatched left, unmatched right), the fan-out note and the LEFT JOIN NULL note are good teaching content. They are worth turning into the matched/unmatched view.

## 2. Live results: what the visualizer shows for complex queries today

Rail and counts were recorded at both widths and were identical at 1440 and 390.

| Query | Rail (steps) | What is shown | What is missing | What is wrong |
| --- | --- | --- | --- | --- |
| cte3 | `FROM + JOIN → SELECT → ORDER BY` (3) | Step 1 lists the three CTE relations as **input tables**: "CTE order_totals · 100 rows", "CTE customer_revenue · 89 rows", "CTE top_customers · 30 rows". Then `top_customers t`, `customers c`, the join result (30), "right rows with no partner, dropped by JOIN (61 rows)" and the unmatched sample. The board draws 14 of 30 matched pairs in six colours (`stage-cte3-1440-dark-step1-rowflow.png`). The Structure tab shows CTE counts with "← reads ..." and a mermaid chain `order_totals → customer_revenue → top_customers → main query` (`cte3-1440-dark-tab-Structure.png`). | The CTE pipeline is invisible in the timeline: there are no steps for any CTE body (no JOIN, GROUP BY or WHERE inside them). The `(SELECT AVG(revenue) ...)` inside `top_customers` appears nowhere. No CTE dependency view sits beside the steps. You cannot click a CTE to see its rows or to highlight it in the editor. | The stage tables for step 1 are a stack of six to eight tables, about 1,500 px tall, inside a 510 px pane (`stage-cte3-1440-light-step1-classic-tables.png`). Values like `4703.689996171892` and `608.6799993485213` print raw (double precision), and nothing shows them rounded. In dark mode the mermaid diagram draws **light boxes on charcoal** (`cte3-1440-dark-tab-Structure.png`), because the mermaid theme does not follow the site theme. The Structure join line reads `ON (c .customer_id = t .customer_id)`, with a stray space from the AST printer. |
| correlated | `FROM → WHERE → SELECT → ORDER BY` (4) | WHERE marks the whole predicate including the subquery, in the visualizer and in Monaco. The board shows kept and removed lanes with per-row `true` / `false` (`correlated-1440-light-step2.png`). The note says the subquery is correlated and "PostgreSQL evaluates it again for each outer row". Plan: `Seq Scan ... (unit_price > (SubPlan 1))` with Aggregate and Index Scan children. | There is no per-outer-row view. The learner never sees the inner value (`AVG = 20.50` for category 2) next to the outer `unit_price`, so `true` / `false` cannot be checked. Nothing groups the rows by their correlation key (category). The plan child is not labelled "SubPlan 1", even though the filter refers to it by that name. | Console error on every run: `error: missing FROM-clause entry for table "p"` from `pglite.worker`. A trace query runs the correlated subquery on its own (see C's audit). The learner sees nothing, but it is a failed query and console noise. Card text is cut to about 12 characters ("Grandma's …"). |
| nestedIn | `FROM → WHERE → SELECT → ORDER BY` (4) | WHERE tables: "IN subquery result · 31 rows" (the outermost subquery only), then the rows tested, kept (30) and removed (61). | The two inner levels (orders IN order_details IN products) are invisible. The learner cannot see 1 category → n products → n order lines → n orders → 31 customers. Nothing explains why 31 subquery values keep only 30 customers. | The Flow diagram says **"1 subquery inside"** for a predicate with three nested subqueries, while the Structure tab says "3 nested subqueries" (report text for both tabs). The two views contradict each other. The plan is a semi-join rewrite (Nested Loop plus Aggregate by `o.customer_id`). Nothing links those nodes to the subqueries, and nothing tells the learner that the order differs from the text. |
| window | `FROM + JOIN → GROUP BY → COUNT → ORDER BY` (4) | Join (LEFT, fan-out 91 → 102, 2 unmatched kept with NULL), group buckets (91 groups), aggregate collapse. Step 3 marks the whole SELECT list, window calls included (`window-1440-light-step3.png`). | **There is no window step at all.** RANK and the running SUM never get a stage, partitions are never shown and the frame (`ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`) is never shown. Cause: B-14 (the window regex misses nested parentheses) and B-01 (`pgsql-ast-parser` rejects every frame). | The Flow diagram and Relationships tabs show only "The SQL parser couldn't read this statement, so no diagram is drawn (Syntax error at line 4 col 10:)" (`window-1440-dark-tab-Flowdiagram.png`). Structure falls back to "clause analysis". The step labelled "COUNT" covers the whole SELECT, so the learner reads that RANK and SUM are part of the COUNT step. |
| window2 | (see section 2.1) | | | |
| unionAll | `UNION → ORDER BY` (2) | UNION board: left 11, right 3, result 14, "Every row is kept, duplicates included". Set-op notes give column count and names. Structure lists both branches with counts. Flow shows two branches into "UNION ALL · duplicates kept". | The branch WHERE filters are not steps. Each branch is one opaque input. | (a) The rail label says **UNION** for a UNION ALL (the live text says "UNION ALL"). (b) Step 1's highlight is invisible: `cx-mark` has no colour for the `union` / `intersect` / `except` clauses (`classic-motion.css:71-81`), so `--cx-c` is unset and the mark draws nothing (`unionAll-1440-light-step1.png`, no visible mark over 189 characters). (c) Step 2 reads "**ORDER BY : sort the rows.**", "ORDER BY  puts the 14 rows in order." with an empty key, "The rows before and after the sort could not be fetched", and no board (`unionAll-1440-dark-step2.png`). The ORDER BY of a set operation loses its key (see B-04). |

### 2.1 window2 (window without GROUP BY) and the scrolled stage views

Rail: `FROM → WINDOW → SELECT → ORDER BY` (4), the same at both widths (`stagereport-window2-1440_390.json`).

- **WINDOW step works when OVER has no nested parentheses.** The board says "the 18 rows drawn gather into 3 partitions (8 overall) and each keeps its place while gaining price_rank". Partition header cards read "1 · ×12" and rows carry "price_rank = 4 (tie)". The tie note is correct: "3 rows have the same p.unit_price DESC (18.00). RANK gives them the same value and then skips numbers" (`stage-window2-1440-light-step2-rowflow.png`).
- **Missing:**
  - The second window function (`AVG(...) OVER (PARTITION BY category_id)` AS `cat_avg`) is never drawn on the board. Only the first function's value appears.
  - The frame is never named. RANK with ORDER BY uses the default `RANGE UNBOUNDED PRECEDING → CURRENT ROW`, and AVG without ORDER BY uses the whole partition. This difference is the point of the lesson.
  - Nothing shows which rows feed a row's value.
- **Wrong or weak:**
  - After the move, the left "Rows 77" lane is an empty half of the board.
  - At 390 the card text is cut to "+ 1 · 1 …" and the product name disappears; "price_rank =…" is truncated (`stage-window2-390-dark-step2-rowflow.png`).
  - Step 3 (SELECT) has `kind: "none"`: no board, only an output table.
  - Partition colours are blue, pink and green dots (the old palette inside the warm page).

Scrolled captures of the board, the explanation and the tables at each step (`stage-cte3-*`, `stage-window2-*`, `stage-correlated-*`, `stage-nestedIn-*`, `stage-unionAll-390-*`) confirm these points:

- The floating step bar ("Step 1 of 3 · FROM + JOIN") follows the scroll correctly at both widths and covers the top 36 px of the region under it.
- The explanation is always under the board.
- The cte3 step-1 table stack runs past the bottom of the pane.

### 2.2 Layout observations common to all five

- **1440, about 510 px pane.** Before the first row of the board, the learner passes all of these: stale notice, Visualize button, tabs, head, a 6-line SQL box, rail and player. That is about 470 px of chrome; the board starts at y ≈ 700 in a 900 px window (`correlated-1440-light-step1.png`). The explanation always sits **below** the board (the pane is narrower than 40rem), so reading "What is happening?" means scrolling past up to 18rem of board. The "Tables" section then follows.
- **390.** The first full screen is page header, title, timer, "Jump to the editor", the tab strip, the stale notice, the Visualize button, five tabs on two lines, the head and the SQL box. The rail appears at the bottom and the player is below the fold (`cte3-390-light-step1.png`, `correlated-390-dark-step2.png`). The editor is in a separate panel, so editor sync cannot be seen at the same time. In the stage tables only two columns fit (`product_id`, `product_name`). For correlated WHERE, the column that carries the verdict and `unit_price` are off to the right behind "More columns to the right: scroll sideways". The three tables (tested 77, kept 27, removed 50) stack to about three screens (`stage-correlated-390-light-step2-classic-tables.png`).
- **The "New here? Open the 1-minute welcome" toast** covers the bottom-left of the pane in every anonymous screenshot, at both widths.
- **SQL box.** It is capped at 7.5rem (`classic-ui.css:14`), so a 17-line CTE query shows 6 lines. The CTE bodies scroll out of view and nothing marks them, because only top-level clause ranges exist.

## 3. Theme, motion and identity

### 3.1 Theme Studio tokens

- Everything in `classic-ui.css` and `classic-motion.css` reads `rgb(var(--color-*))` tokens, so the Original preset and the derived presets (`lib/theme/derive.ts`, `presets.ts:83-236`) re-skin the visualizer. The one exception is the group palette.
- **Group palette.** `--cx-g0..5` are fixed triplets on `:root, html.light` and `html.dark` (`classic-motion.css:10-26`). They do not come from the theme, so on Arctic Light, Ocean Dark, Forest Technical, Minimal Light, Midnight, Forge Ember or a custom theme they stay the Original values. Their contrast is checked only against the Original surfaces (comment at `:8-9`). PHASE4B section 10 left them alone on purpose. Six hues is also visually loud inside the ledger (`stage-cte3-1440-dark-step1-rowflow.png`: blue, pink, green, orange, violet and cyan stripes on every card).
- **Mermaid.** The CTE flow (`VizViewClassic.tsx:309`) and the React Flow `Controls` panel in the Flow tab do not follow the theme in dark: light boxes on charcoal (`cte3-1440-dark-tab-Structure.png`, and the white control squares at the lower left in `correlated-1440-dark-tab-Flowdiagram.png`).
- **Fonts.** The visualizer uses `font-mono` and `font-sans` utility classes only. It names no font, so the user's font choice applies.

### 3.2 Motion Studio and reduced motion

- `useReducedMotion()` (`lib/visual/motion.ts:31-33`) is OS || profile "reduced". The board, `cx-mark`, `cx-fill` and `cx-inspect` honour it (`classic-motion.css:101-106`). Good.
- **Speed is not followed.** CSS durations use `--motion-*`, which scale with `--motion-scale` (`site.css:388-394`). The board's row moves use inline milliseconds from `frameDelay(speed)` (`RowFlowClassic.tsx:131-136, 339`), so the Motion Studio speed (slow 1.6x, fast 0.65x, `lib/motion-studio/types.ts:37`) does not reach the main animation. The playback tick has the same problem.
- **Profile effects are not followed.** The flow-diagram boxes scale on hover and when active (`QueryDiagram.tsx:28-33`) regardless of the `hover` effect toggle. They also use `transition-all`, which the upgrade contract forbids.
- `MotionToggle` is a shortcut to the Motion Studio profile, which is the right model. It sits in the visualizer head beside Reset and takes a whole row at 390.

### 3.3 Forged ledger conformance

Checked against `PHASE4B_DESIGN_SYSTEM.md` section 8:

| Rule | State in the visualizer | Evidence |
| --- | --- | --- |
| Focus is the global bone ring; never `focus:ring-accent` | **Broken**: 8 rules set an ember (`--color-accent`) outline. | `classic-ui.css:11, 65, 92`; `classic-motion.css:43, 87-89, 91` |
| Ember = earned or changed | Mostly right: progress fill, "out" chip, fan-out note. Debatable: done rail steps are ember-tinted (`ClassicStepRail.tsx:13`), and the Structure join-type tag is `bg-accent-dim` (`VizViewClassic.tsx:295`). | |
| No shadows except overlays | The step bar has `box-shadow: 0 4px 12px` (`classic-ui.css:83`). It floats, so it may count as an overlay; it also has a 0.625rem radius. | |
| 0-2 px corners, no round text pills | `cx-bar` track `border-radius: 9999px` (`classic-motion.css:92`); scrollbar thumb 999px (`classic-ui.css:64`); scroll fade `0.5rem` (`:66`); `cx-mark` 0.25rem (`classic-motion.css:69`). The legend swatches are `rounded-sm`, which is fine. | |
| No gradients | The scroll fade is a `linear-gradient` (`classic-ui.css:67`). It is functional (an edge cue), but it is still a gradient. | |
| Mono for measurements, `(N rows)` footers | Counts are mono or tabular. Tables say "first 20 of 77 rows" in the caption **above** the table, and there is no `RowCount` footer. Labels are tracked-caps Inter ("ROWS MOVING THROUGH FROM", "WHAT IS HAPPENING?"), the eyebrow pattern 4B replaced with `SchemaEyebrow` (`-- 02  WHERE`). | `RowFlowClassic.tsx:223`, `ClassicExplain.tsx:28` |
| `Null` primitive (`∅`) for missing values | The visualizer prints the word `NULL` in italics (`ClassicTable.tsx:73-75`). 4B says "Do not: the word null or N/A in a data cell". | |
| Hairlines separate, a 3 px rule opens a section | The visualizer is a stack of bordered boxes: player box, board box, join-detail box, scroll box, set-op box. There are no rules. | |
| Colour never carries state alone | Board tones pair with a glyph (✓ × ↔ ★) and a word. Group colours pair with a number. Good. | `RowFlowClassic.tsx:22-28` |

## 4. Findings

| ID | Area | Severity | Finding | Evidence | Reuse / change |
| --- | --- | --- | --- | --- | --- |
| D-01 | Timeline | High | The timeline is one flat level of top-level clauses. CTE bodies, subqueries (nested, correlated, IN) and set-op branches have no steps. A 3-CTE query plays as 3 steps. | Live cte3 rail `FROM + JOIN → SELECT → ORDER BY`; nestedIn rail has 4 steps for 4 SELECTs; `ClassicStepRail.tsx:7-20` | Change: an adaptive timeline over B's `ExecutionStage[]`, grouped by block (section 5.1). |
| D-02 | Window | Critical (visible) | A window query with GROUP BY or nested parentheses in OVER gets no window step. The SELECT step is labelled with the aggregate ("COUNT"), and the Flow and Relationships tabs are empty. | Live window run; root causes B-14, B-01 | Change: needs B's model. D adds the partition and frame view (5.6). |
| D-03 | Set operation | High | Rail says UNION for UNION ALL. The set-op highlight is invisible (no `cx-mark` colour for union, intersect, except). The trailing ORDER BY has an empty key and no rows. | `unionAll-*` shots; `classic-motion.css:71-81`; `VizViewClassic.tsx:176` | Fix the label and the mark colour in D's files. The ORDER BY step needs B-04 / C. |
| D-04 | Correlated | High | There is no per-outer-row view. The verdict is shown but not its inputs (outer value vs inner result), and a hidden trace query fails on every correlated run. | `correlated-1440-light-step2.png`; console `missing FROM-clause entry for table "p"` | New `ClassicCorrelated` view fed by C's `perOuterRow` (5.7). |
| D-05 | Subqueries | High | Nested subqueries are opaque. The Flow tab counts 1 subquery where Structure counts 3. | nestedIn report, both tabs | Structure tree from B's blocks (5.2). Retire the count sentences. |
| D-06 | CTE | High | CTE relations appear only as an undifferentiated stack of input tables on the first step. The dependency view is a mermaid chain on another tab, theme-blind in dark, and you cannot click it. | `stage-cte3-1440-light-step1-classic-tables.png`, `cte3-1440-dark-tab-Structure.png`, `VizViewClassic.tsx:297-311` | New CTE dependency diagram in SVG (5.3). Drop mermaid from the visualizer. |
| D-07 | Layout | High | At the real pane width (about 510 px) the board starts about 470 px down, and the explanation is always below the board. At 390 the board starts more than two screens down. | §2.2; `classic-ui.css:51-56` (two columns only at 40rem or more) | Collapsible panels, a compact sticky control strip, and a mobile layout (5.11, 5.12). |
| D-08 | Data grid | Medium | Tables are capped at 20 rows, truncate at 14rem and cannot expand a row. Doubles print raw (`4703.689996171892`). NULL is the word "NULL". The caption sits above and there is no `(N rows)` footer. Step 1 of cte3 stacks about 8 tables. | `ClassicTable.tsx:23-87`; stage-cte3 tables shot | `ClassicGrid` with expandable rows, a numeric display format (full value on expand), `Null`, `RowCount` (5.8). |
| D-09 | Editor sync | Medium | One range per step, top-level clauses only. `highlightInEditor` relocates the text with `indexOf`, so it silently does nothing once the editor text has changed. Nothing inside a CTE or subquery can be highlighted, and nothing goes from editor to step. | `lib/vizHistory.ts:65-84`, `useClassicStep.ts:15-19`, B-19 | Multi-range, two-way sync with a stale check (5.9). Needs an API from A. |
| D-10 | Plan view | Medium | `PlanTree` ignores `Subplan Name`, `Parent Relationship`, `CTE Name` and loops. It prints `~67 rows` per node without saying "estimated" on the node. It does not link plan nodes to query blocks, and nothing tells the learner when the plan order differs from the text (semi-join rewrite in nestedIn). | `PlanTree.tsx:4-23, 51-71`; plan text in reports | Database Plan Mode (5.10) on C's extended `PlanNode`. Leave `PlanTree` for its other users (`PracticePanel`, `VizView`). |
| D-11 | Theme | Medium | The group palette `--cx-g0..5` is not theme-derived. It is unchecked on six built-in presets and on custom themes, and six hues read as the old palette. | `classic-motion.css:10-26` | Derive the group colours from the heat ramp and steel, or add them to `derive.ts` (A/theme owner). Fewer hues plus number marks (5.4). |
| D-12 | Theme | Medium | Mermaid (Structure) and the React Flow controls do not follow dark mode. | Dark Structure and Flow shots | Replace in the visualizer with own SVG. QueryDiagram restyle only if kept. |
| D-13 | Identity | Medium | Ember focus outlines in 8 places break the 4B focus rule. | `classic-ui.css:11,65,92`; `classic-motion.css:43,87-91` | Delete them and let the global ring apply. |
| D-14 | Identity | Low | Boxed panels instead of rules; tracked-caps Inter labels; round progress track; shadowed and rounded step bar; gradient scroll fade; the word NULL. | §3.3 | Re-set in the ledger idiom during stage 2. Not a separate pass. |
| D-15 | Motion | Low | Board durations and the playback tick ignore the Motion Studio speed. `QueryDiagram` hover scale ignores the hover toggle and uses `transition-all`. | `RowFlowClassic.tsx:339`; `QueryDiagram.tsx:28` | Multiply by `getMotionConfig().speedScale`. Use the `motionEffectOn("hover")` gate. |
| D-16 | Accessibility | Medium | The Flow diagram is `role="img"` but its boxes are clickable (`onSelect`), so the selection is mouse-only and hidden from AT. | `QueryDiagram.tsx:110` | The structure tree (5.2) is a real `tree` with keyboard access. The diagram becomes a decorative mirror. |
| D-17 | Text | Low | Board cards cut text to about 12 characters in 3-lane layouts ("Grandma's …", "customer · …"). | `correlated-1440-light-step2.png`, `unionAll-1440-light-step1.png` | Keep: the inspector shows the full row. Show the key column first (RowGutter) and wrap to 2 lines when the lane is narrow. |
| D-18 | Page | Low | The anonymous "New here?" toast covers the bottom-left of the visualizer at both widths. | All screenshots | Not D's file. Flag it to the shell owner. Reserve bottom padding for the mobile control strip. |
| D-19 | Duplication | Info | `ClassicStepBar` and `ClassicPlayer` are two views of one state, which is fine. `PlaybackBar` in `Playback.tsx` is a third, unused by the classic path. | `Playback.tsx:25-48` | Keep `usePlayback` as the only state. Do not add a fourth control set. Fold the step bar into the compact strip (5.1). |
| D-20 | Data provenance UI | Info | `SourceBadge` knows Executed, Parsed, Plan and Estimated. C proposes `exact`, `exact-this-run`, `derived`, `illustrative` and `not-run`. | `VizViewClassic.tsx:34-44`; C_AUDIT stage-2 `Exactness` | One `ExactnessMark` component maps C's values. Keep the "Executed" text for the existing spec assertions on executed stages. |
| D-21 | Window | High | Even when the WINDOW step exists (window2), the board draws only the first window function. `cat_avg` is missing, the frame is never named (the default RANGE frame vs the whole partition), and at 390 the card shows "+ 1 · 1 …" with no product name. | `stagereport-window2-1440_390.json`, `stage-window2-390-dark-step2-rowflow.png` | `ClassicWindowView` (5.6) with one tab per function and an explicit frame. |
| D-22 | Mobile | Medium | At 390 the stage tables show 2 columns. The verdict and comparison columns of a WHERE step are off-screen, and three tables stack to about three screens. | `stage-correlated-390-light-step2-classic-tables.png` | Tabbed grid, key column first, verdict column pinned next to the key (5.8, 5.12). |

## 5. Design direction (forged ledger, upgrading the classic visualizer in place)

The numbers inside the ASCII sketches are placeholders that show the layout. Some are taken from the live runs (counts such as 91 → 30); others are invented to fill the grid (for example AVG = 23.06, SUM(total) = 5192.34). Nothing in the sketches is a claimed result, and stage 2 renders only captured values.

These are common to every piece:

- The visualizer is a **ledger sheet**, not a dashboard. Sections open with a 3 px ink rule and a `SchemaEyebrow` (`-- 03  WHERE`). Rows are separated by hairlines. Counts are mono with `tabular-nums`. Every list and grid ends with `RowCount` (`(30 rows)`), and missing values are `Null` (`∅`). Panels are not boxed. Only the one surface that earns it (the data grid of the current step) sits on `surface-raised`, with a `chamfer` top-right.
- **Ember** marks only what this step **changed**: rows added, kept, the output column computed here, the progress fill. **Steel** marks the second series: the inner or subquery side, estimated plan numbers. Verdicts use `success` and `danger` plus a glyph and a word. Grouping uses the heat ramp (`heat-1..4`) plus a printed key, never more than four tints at once. When there are more groups, the key number carries them.
- **Motion**: only `transform` and `opacity`, durations from `--motion-*` times `--motion-scale`, gated by `useReducedMotion()`. Under reduced motion every animated piece has a static Before / After or a highlighted state.
- **Exactness**: every number carries the `ExactnessMark` of its source. The mark is mono and small: `EXEC`, `EXEC·RUN`, `DERIVED`, `ILLUS.`, `PLAN·EST`, `PLAN·ACT`, `NOT RUN`, each with a tooltip giving C's `reason`.
- **Three orders are never mixed in one view.** The Learning timeline is pedagogical logical order and says so in its eyebrow (`-- LOGICAL ORDER`). The text order lives in the editor and the SQL box. Plan Mode is the physical plan (`-- POSTGRESQL PLAN`).

### 5.1 Adaptive execution timeline (replaces the flat rail, keeps its test id)

A vertical ledger of stages grouped by block in pedagogical order. Every row reads like a psql line: number, operation, the learner's own clause text (one line, mono, ellipsis), rows in → out, delta, exactness.

- **Adaptive.** The timeline expands the blocks that matter to the current step and collapses the rest to a single summary row (`▸ CTE customer_revenue · 2 steps · 89 rows`).
- **Wide container (40rem or more).** The full ledger sits in the left column.
- **About 510 px pane.** The ledger shows the active block expanded and the others as one-liners, plus a horizontal **step strip** (the current rail, now per block) above the stage.
- **390.** A **compact strip**: `‹  -- 03/09 WHERE · customer_revenue  91→30  ›`. It sits at the bottom of the screen and opens the full ledger as a sheet.

```
-- LOGICAL ORDER                                          (9 steps)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 CTE order_totals                                    100 rows EXEC
   01  FROM orders o JOIN order_details od ON …     100 → 1,360  +
   02  GROUP BY o.order_id, o.customer_id         1,360 →   100
 CTE customer_revenue  ← order_totals                 89 rows EXEC
 ▸ 2 steps
 CTE top_customers  ← customer_revenue                30 rows EXEC
▌03  WHERE revenue > (SELECT AVG(revenue) …)          89 →  30  −59
   └ scalar subquery · runs once · 1 row          [inner] steel
 main query
   04  FROM top_customers t JOIN customers c …         30 →  30
   05  SELECT c.company_name, c.country, t.revenue     30 →  30
   06  ORDER BY t.revenue DESC                         30 →  30
──────────────────────────────────────────────────────────────────
                                                        (30 rows)
```

- `▌` is the current step: a 2 px bone rule on the left with a `chamfer-tl` notch (the same device as the active nav). There is no fill.
- Done rows stay ink. The "−59" delta is `danger` text with "removed" in the tooltip. A "+" fan-out is `accent-muted`.
- Rows that are not run (illustrative) are `ink-faint` with `ILLUS.`.
- **Semantics.** The timeline is an `ol aria-label="Stages"` with `data-testid="classic-step-rail"`. Steps are `button`s with `aria-current="step"` on the active one, so the existing specs keep working (they click the rail buttons by index and read `aria-current`). Block headers are `h4` inside the `ol` as `li role="presentation"`, not buttons, so the button index is still the step index.
- **Controls.** These stay as today: `ClassicPlayer` (restart, previous, play/pause, next, speed, slider, live text). Re-set: segmented ember progress with **block boundaries** as taller ticks, square ends, no rounded track. The floating `ClassicStepBar` becomes this compact strip at every width (same names "Step bar: back", "auto-run", "stop", "forward", which the specs use).
- **Play across blocks.** Autoplay walks the ledger in order. Entering a new block shows its header row for one tick, so the learner sees "now inside CTE customer_revenue".

### 5.2 Interactive query structure tree

This replaces the Structure tab's lists and the Flow tab as the primary structure view. The React Flow diagram stays available as "Diagram" for the current Flow tab users, re-themed and labelled as a mirror of the tree. The tree is an indented outline of B's `QueryBlock`s with the clauses inside each block. It is a real ARIA `tree`: arrow keys move, Enter selects, Space toggles.

```
-- STRUCTURE                                     WITH (3 CTEs) + SELECT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
▾ main query  SELECT                                         30 rows
  ├ FROM   top_customers t ⟶ cte  ·  JOIN customers c ON …
  ├ SELECT c.company_name, c.country, t.revenue
  └ ORDER BY t.revenue DESC
▾ cte top_customers                                          30 rows
  ├ FROM   customer_revenue ⟶ cte
  └ WHERE  revenue > ( … )
      └▾ subquery · scalar · uncorrelated                     1 row
          ├ SELECT AVG(revenue)
          └ FROM   customer_revenue ⟶ cte
▸ cte customer_revenue                                       89 rows
▸ cte order_totals                                          100 rows
```

- Selecting a node highlights its `SourceRange` in the SQL box and in the editor (5.9). If the node has stages, it seeks the timeline to the block's first stage. Nodes without stages say why ("not visualized: LATERAL · parser-unavailable"), using B's registry `Fallback` reason.
- Correlated subqueries carry a steel `↖ p.category_id` marker that names the outer reference (B's `outerRefs`). Hovering or focusing it highlights both ends in the SQL box.
- At 390 the tree is the "Structure" sheet. Lines become indentation only, without box-drawing glyphs, and each row is at least 44 px tall.

### 5.3 CTE dependency diagram

Own SVG, about 150 lines, no new dependency and no React Flow. It is a left-to-right layered DAG of CTEs and the main query, drawn as ledger "plates": a hairline rectangle with `chamfer` top-right, the name in mono, the row count with `ExactnessMark`, and the number of steps.

```
-- CTE DEPENDENCIES                                   topological order
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
┌──────────────┐    ┌──────────────────┐    ┌───────────────┐    ┌──────┐
│order_totals  ◢    │customer_revenue  ◢ ─┬─▶│top_customers  ◢ ──▶│ main │
│100 rows EXEC │──▶ │89 rows EXEC      │  └─▶│ (AVG subquery)│    │30 rows
└──────────────┘    └──────────────────┘     └───────────────┘    └──────┘
        unused CTEs: none                    recursive: none
```

- Edges are 1 px ink-faint. The edges on the path of the current step are 2 px ink. The plate of the block that holds the current step has a bone 2 px left rule.
- Clicking a plate seeks to that block and highlights its definition range plus every reference range.
- A recursive CTE draws a self-loop with an "iterations" tally (C's `iterations`, using `Tally` for 20 or fewer).
- An unused CTE is drawn dashed with the word "unused".
- Placement: this shows above the timeline whenever the query has a WITH. It collapses to one line (`order_totals → customer_revenue → top_customers → main`) when the panel is collapsed or at 390.

### 5.4 Join matched / unmatched views

This extends today's join detail (the five counts, fan-out, the unmatched notes) into a three-band ledger. **Matched pairs** sit in the middle. **Unmatched left** and **unmatched right** sit at the sides, and each band is labelled "kept with ∅" or "dropped" according to the join type.

```
-- 04  JOIN customers c ON c.customer_id = t.customer_id      INNER
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 left  top_customers t   30     right  customers c   91
 ┌ matched pairs ────────────────────────────── 30 pairs ─ EXEC ┐
 │ t.customer_id  revenue    ⟷  c.customer_id  company_name     │
 │ LONEP          2145.50    ⟷  LONEP          Lonesome Pine …  │
 │ OLDWO          2237.30    ⟷  OLDWO          Old World Del …  │
 └──────────────────────────────────────────────── (30 rows) ───┘
 unmatched left    0  —                    unmatched right  61  dropped
                                           ALFKI  Alfreds …   ✕
                                           ANATR  Ana Truj …  ✕
                                                         (61 rows)
 fan-out: none (1 match per left row at most)
```

- Toggles: `Matched · Unmatched left · Unmatched right · All` as a ruled segmented control (no pills). The key column is a `RowGutter`. Join keys are bold mono. A LEFT JOIN shows `∅` cells for the missing side.
- The animated board stays as the "Rows moving" view. It uses at most four heat tints plus the pair number, instead of six hues.

### 5.5 Group inspector

This follows the GROUP BY and aggregate steps. On the left is a list of groups: key, row count, and a `HeatBar` for size when there are more than 3 groups. On the right are the rows of the selected group and the aggregate arithmetic. Every value comes from C's capture, and E's text explains it.

```
-- 02  GROUP BY customer_id → SUM(total), COUNT(*)        89 groups
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 key        rows  ▮▮▮▯      │ group FOLKO · 3 rows             EXEC
 FOLKO         3  ███▏      │ order_id   total
▌BONAP         3  ███▏      │ 10331      1206.56
 ERNSH         2  ██▏       │ 10340      2436.18
 …                          │ 10362      1549.60
           (89 groups)      │ ──────────────────────────────
                            │ SUM(total) = 5192.34   COUNT(*) = 3
                            │                          (3 rows)
```

- Each HAVING step adds a verdict column (✓ kept / ✕ removed, plus the value).
- With more than 20 groups the list is virtualised and capped (C's `truncated`), and the count is always exact.
- At 390 the two panes stack, and the group list is a horizontal scroller of key chips.

### 5.6 Window partition and frame highlighting

A grid of the window step's rows, sorted by partition and then window order. Partition bands are separated by a 3 px rule with the partition key in the margin. Selecting a row highlights its **frame**: the rows that feed its value, from C's `frames` (same-query capture). The current row has a bone 2 px left rule. Rows in the frame get a steel tint plus a `▕` glyph in the gutter. Rows outside it stay plain.

```
-- 05  WINDOW  SUM(n) OVER (PARTITION BY country ORDER BY n DESC
               ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 country  company              n   rank  running         frame
━━ Germany ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ partition 9 rows
▕  Germany  Blauer See …       2     1      2            ▕
▕  Germany  Alfreds …          2     1      4            ▕
▌  Germany  Königlich …        1     3      5  ◀ current ▕
   Germany  Lehmanns …         1     3      6
━━ Mexico ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ partition 5 rows
 frame of row 3: rows 1–3 of Germany (ROWS, unbounded preceding → current)
 peers: rank ties on n = 1 (rows 3–4)                     EXEC·RUN
```

- RANK and DENSE_RANK show the peer group (a tie bracket in the margin). RANGE frames show peers included. A default frame is spelled out ("RANGE UNBOUNDED PRECEDING → CURRENT ROW, the default when ORDER BY is present").
- Several window functions in one step get one tab each (`RANK`, `SUM`). The output column computed at this step is the one ember-marked header.
- Reduced motion: no sweep. The frame is highlighted at once.

### 5.7 Correlated per-outer-row view

For a correlated subquery stage, a two-column ledger: the outer row on the left, the inner evaluation on the right, for a chosen set of outer rows. C's `perOuterRow` gives selected rows, not all of them. The selection rule is shown ("first 8 outer rows, one per category").

```
-- 02  WHERE p.unit_price > ( SELECT AVG(p2.unit_price) … WHERE
                              p2.category_id = p.category_id )
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 outer row (products p)            │ inner, re-evaluated for this row
 #  product          cat   price   │ ↖ p.category_id = 2  AVG = 23.06
 6  Grandma's …       2    25.00   │ 25.00 > 23.06  ✓ true   kept
 3  Aniseed Syrup     2    10.00   │ 10.00 > 23.06  ✕ false  removed
 1  Chai              1    18.00   │ ↖ = 1  AVG = 37.98
                                   │ 18.00 > 37.98  ✕ false  removed
 inner evaluations shown: 8 of 77 outer rows                EXEC·RUN
 PostgreSQL's plan: SubPlan 1, ~77 loops (estimated)       PLAN·EST
```

- The outer reference is steel. Consecutive rows that share a correlation value are bracketed, which shows why the planner may cache the result. That is only a hint, labelled as such, and never claimed as fact.
- Selecting an outer row highlights the outer reference and the inner predicate in the SQL box and the editor (two ranges).
- At 390 the right column folds under each outer row as a second line.
- IN, EXISTS and NOT EXISTS use the same layout. The right side shows "found / not found", plus up to 3 matching inner keys.

### 5.8 Compact data grids with expandable rows

`ClassicGrid` evolves `ClassicTable` and keeps its strengths: sticky header and first column, the sideways hint, tabular numbers. It adds these:

- **Density.** 28 px rows, 12 px mono. The key column is a `RowGutter` in the margin (`ink-faint`, right-aligned).
- **Expandable row.** A disclosure in the gutter (`▸`), or Enter on a focused row, opens a definition list of every column with its full untruncated value, its type (from B's catalog when known) and where it came from (base table, CTE, computed here). One row is open at a time. The grid has `role="grid"` with roving focus and Up/Down/Home/End.
- **Numbers.** Values are shown as the engine printed them, up to 2 decimals for display when the type is double or numeric and the text is longer than 10 characters. The full value appears in the expanded row and the `title`, and a `≈` marks the rounded display. Nothing is rounded in data or in copies.
- **Null** is `∅` (the `Null` primitive). An empty string is `''` in faint text.
- **Footer.** `RowCount` (`(30 rows)`), and "showing 20 · load 20 more" when C's capture holds more rows (capped by C). Where the count is exact but the rows are a sample, the footer says "(89 rows) · 20 shown".
- **Multiple tables per step.** These go in a ruled tab strip (`in · out · removed · cte order_totals …`) instead of a stack. The step's own output is selected by default.

```
 in   out ▾  removed 61   cte order_totals   cte customer_revenue
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      company_name            country   revenue
  1 ▸ Folk och fä HB          Sweden    ≈12,905.32
  2 ▾ Gourmet Lanchonetes     Brazil    ≈ 9,578.85
      company_name  Gourmet Lanchonetes       text · customers
      country       Brazil                    text · customers
      revenue       9578.849982421845         float8 · cte top_customers
  3 ▸ Bólido Comidas …        Spain     ≈ 8,095.04
───────────────────────────────────────────────── (30 rows) · 20 shown
```

### 5.9 Editor ↔ step synchronisation

- **Step to editor.** Every stage carries one or more `SourceRange`s from B: the clause plus, for a subquery step, the reference site. The SQL box marks them all: the primary range in the clause colour, secondary ranges with a dotted underline only. Editor sync calls A's API with the same ranges and a text hash, and it does nothing when the hash does not match the current editor text. In that case the stale notice says "Editor changed since this visualization". One writer stays: the effect that reads `ClassicStep.ranges` and the tab.
- **Editor to step.** With the cursor inside a block's range and the visualizer open, the matching structure-tree node shows a `◂ cursor` marker, and a small "Go to step 03" link appears on the compact strip. It never auto-seeks while playing, and the learner always confirms the move. Debounced with A's cursor events (250 ms, A's debounce).
- **Colours.** `cx-mark` colours come from tokens per clause kind, with a fallback for every kind. This fixes the invisible union mark. Inside the editor the decoration class uses the same token through `viz-clause-highlight[data-clause]`.
- **390.** The editor is in another panel, so the SQL box is the sync target. A "Show in editor" button switches panel and highlights.

### 5.10 Learning Mode vs Database Plan Mode

A two-state ruled toggle in the visualizer head: `LEARNING · logical order` | `DATABASE PLAN · PostgreSQL`. It replaces the separate "Execution plan" tab as the primary switch. The tab stays as an alias for the existing spec, which lists five tabs, so tab and mode stay in sync.

- **Learning.** The timeline (5.1), the stage views and the explanation.
- **Plan.** A plan ledger built from C's typed `PlanNode`:
  - each node shows estimated rows and cost in steel, marked `PLAN·EST`;
  - after a confirmed ANALYZE, actual rows × loops, average per loop and time, marked `PLAN·ACT`;
  - `SubPlan n`, `InitPlan`, `CTE Scan` labels;
  - a column "query block", linked to B's block when C can match it (by relation, alias, CTE name, subplan name), otherwise "—";
  - selecting a node highlights the linked block's range.
  A banner says it plainly: "This is the order PostgreSQL chose. It can differ from the logical order. Example in this plan: the IN subqueries became a semi-join."

```
-- DATABASE PLAN                         PLAN·EST   [Run EXPLAIN ANALYZE]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 node                               est rows  est cost  actual  block
 Sort  by p.category_id, …               67    1650.2      —    main
 └ Seq Scan products p                   67    1648.0      —    main
   filter unit_price > (SubPlan 1)
   └ SubPlan 1 · per outer row                                   sub#1
     └ Aggregate                          1       8.2      —    sub#1
       └ Index Scan products p2 …         1       8.2      —    sub#1
```

### 5.11 Panel collapse

Each region is a `ClassicPanel`: a 3 px rule plus `SchemaEyebrow` header with a disclosure button (`aria-expanded`). The regions are SQL, Dependencies, Timeline, Rows moving (board), Data grid, Explanation and Final result. Collapsed panels show a one-line summary:

- SQL: the current clause;
- Board: "12 kept · 8 removed";
- Grid: `(30 rows)`;
- Explanation: its first sentence.

State is stored per learner in localStorage (`sqlp.vizc.panels.v1`, additive). Defaults:

- desktop pane: SQL, Timeline, Board and Explanation open; Grid and Final collapsed;
- 390: Timeline as the strip, everything else collapsed except the current step's main view.

The existing `data-testid`s stay on the panel **content**, and a collapsed panel keeps its content mounted but `hidden`, so the specs that read `data-step-index` from all regions still find them. The release matrix reads `classic-tables` and `classic-explain`, and they stay in the DOM.

### 5.12 Mobile layout (390)

```
┌────────────────────────────────────┐
│ -- VISUALIZE   LEARNING │ PLAN      │  head: mode toggle, ⋯ menu
│ order_totals → … → main   (1 line) │  dependencies, collapsed
├────────────────────────────────────┤
│ SQL  WHERE revenue > ( … )   ▸     │  SQL panel, collapsed to clause
├────────────────────────────────────┤
│ -- 03  WHERE · top_customers        │
│ 89 → 30   −59 removed     EXEC     │  figures, mono
│ [ board: 1 lane at a time, swipe ] │  Kept / Removed lanes as tabs
│ What is happening?  …              │  first answer only, "more ▸"
│ out ▾ (30 rows)                    │  grid, 2 columns + expand
├────────────────────────────────────┤
│ ‹   03 / 09  WHERE · top_cust…   › │  compact strip, sticky bottom,
│      ▶ play   0.5 1 2 4            │  safe-area inset, 44 px targets
└────────────────────────────────────┘
```

- The compact strip is fixed at the bottom with `env(safe-area-inset-bottom)`. "Steps" opens the timeline ledger as a sheet (`role="dialog"`, focus trapped, Escape closes). Swiping the stage horizontally maps to previous and next only when the gesture starts outside the grid and the board. Buttons stay as the primary control.
- The board shows one lane at a time on narrow containers (lanes become tabs: `Input 91 · Kept 30 · Removed 61`), so cards are not cut to 12 characters.
- No horizontal page scroll (the existing spec asserts it). Grids scroll sideways inside themselves as today.

## Reusable as-is

- `usePlayback` and `playbackReducer` (`visual/Playback.tsx:6-15`, `lib/visual/playback.ts`): the one state, its keyboard map and its tests.
- `useClassicStep` and the `ClassicStep` principle (one derived object, `data-step-index` everywhere).
- `ClassicPlayer` behaviour and its accessible names (Restart, Previous step, Play, Pause, Next step, "Playback controls", the slider, `classic-live`, `classic-progress`). Only its styling changes.
- `ClassicSql` scroll-inside-the-box logic and the `data-range` attribute.
- `RowFlowClassic` as the "Rows moving" view: tones with glyphs and words, inspector, roving focus, static reduced-motion boards, Replay, Before and After. Its group colours and durations change (D-11, D-15).
- `ClassicStaleNotice` and `vizSource` (which query is shown).
- `MotionToggle` (the Motion Studio shortcut).
- The ledger primitives (`components/ledger/`: `Rule`, `RowCount`, `SchemaEyebrow`, `RowGutter`, `Null`, `Tally`, `HeatBar`, `ChamferBox`). The visualizer does not use them yet.
- `SetOpView` content (inputs, compatibility, result). It moves into the stage views unchanged.
- The join detail content of `ClassicTables.tsx:35-62`. It becomes the data of 5.4.
- The container-query approach of `classic-ui.css`.

## Needs architectural change

1. **The timeline needs a block-aware stage list.** `viz.stages` (`lib/visualize.ts:38-65`) is top-level only, and its `Stage.clause` cannot express CTE, subquery or branch stages (B-21). The timeline must render from B's `ExecutionStage[]` (with `blockId`) and C's `StageCapture[]`. `ClassicStep` must gain the block, ranges, capture and explanation fields. That is a coordinator-owned change to `lib/visual/classic/contract.ts`. Until then, keep the current `viz.stages` path as the fallback renderer for queries that B's registry marks unsupported.
2. **Ranges.** Highlighting needs several `SourceRange`s per stage (B-19), and editor sync needs a hash-checked, multi-range API from A in place of the `indexOf` in `lib/vizHistory.ts`.
3. **Plan model.** Plan Mode needs C's typed `PlanNode` (subplan, CTE name, loops, estimated vs actual groups) and a node-to-block link. `PlanTree.tsx` is shared with `PracticePanel` and the Cinema `VizView`, so the plan ledger is a new classic component, and `PlanTree` stays as it is.
4. **Host decomposition.** `VizViewClassic.tsx` does the fetching, the queue, the tabs and every view inline (348 lines). Stage 2 splits it into these parts, keeping the root test ids:
   - the host (data and state);
   - `ClassicLayout` (panels, mode);
   - the views.
   The guardrail test (`siteClassicArchitecture.test.ts`) requires that only the host calls `runQuery`. C's runner moves the capture calls out of the host. The test must be updated by its owner to allow `lib/visual/exec/*` to be called from the host only.
5. **Theme tokens for categorical colour.** The group palette needs a theme-derived source (D-11). Either derive it in `lib/theme/derive.ts` (theme owner) or restrict the visualizer to the heat ramp and steel plus printed keys. I recommend the second: no theme change, and it is closer to the ledger.

## Stage 2 proposal

### Components (all in the classic layer, so the guardrail test covers them)

| Component | File | Props (consumes) |
| --- | --- | --- |
| `VizViewClassic` (host, edited) | `components/VizViewClassic.tsx` | Unchanged public props `{ sql, dataset?, onDone?, onClause? }` plus optional `onRanges?(r: SourceRange[] \| null, textHash: string)`. Internally it calls B's `analyzeSql(text, {signal})` → `QueryAnalysis`, C's `runStages(analysis.stages, {signal})` → `StageCapture[]` (streamed), and E's `explainQuery({analysis, captures, plan})` → `ExplainDoc`. Falls back to today's `visualize()` and `traceRows()` path when B returns a `Fallback` or the parser cannot load. |
| `ClassicLayout` | `components/visual/classic/ClassicLayout.tsx` | `{ mode: "learning" \| "plan"; onMode; panels: PanelState; onPanels; width: "wide" \| "pane" \| "narrow"; children slots }` |
| `ClassicPanel` | `components/visual/classic/ClassicPanel.tsx` | `{ id: PanelId; title: string; section?: string; summary: ReactNode; open: boolean; onToggle; children }`. Renders `Rule` + `SchemaEyebrow` + disclosure. Content stays mounted, `hidden` when closed. |
| `ClassicTimeline` | `components/visual/classic/ClassicTimeline.tsx` | `{ items: TimelineItem[]; index: number; onSeek(i); density: "full" \| "pane" \| "strip" }` with `TimelineItem = { stageId; blockId; blockLabel; blockKind: "cte" \| "main" \| "subquery" \| "branch"; label; clauseText; rowsIn?; rowsOut?; exactness: Exactness; reason?; depth }`. Keeps `data-testid="classic-step-rail"`, `ol[aria-label=Stages]` and the button-per-step index. Replaces `ClassicStepRail` (that file is kept as a re-export for one release). |
| `ClassicStepStrip` | `components/visual/classic/ClassicStepStrip.tsx` | The evolved `ClassicStepBar` (same accessible names): `{ pb; item: TimelineItem; count; onOpenLedger }`. |
| `ClassicStructureTree` | `components/visual/classic/ClassicStructureTree.tsx` | `{ analysis: QueryAnalysis; activeBlockId?; cursorBlockId?; onSelect(node: { blockId; range: SourceRange; firstStageIndex? }) }`. |
| `ClassicCteGraph` | `components/visual/classic/ClassicCteGraph.tsx` | `{ ctes: { id; name; dependsOn: string[]; recursive; unused; rows?: number; exactness?: Exactness; iterations? }[]; activeBlockId?; onSelect(blockId) }`. SVG only. |
| `ClassicJoinView` | `components/visual/classic/ClassicJoinView.tsx` | `{ stage: ExecutionStage; capture: StageCapture; joinKind; onRows? }`. Reads `capture.join` and the matched / unmatched row sets. |
| `ClassicGroupInspector` | `components/visual/classic/ClassicGroupInspector.tsx` | `{ stage; capture; aggregates: { expr; alias? }[]; having?: SourceRange }` |
| `ClassicWindowView` | `components/visual/classic/ClassicWindowView.tsx` | `{ stage; capture; windows: { fn; partition: string[]; order: string[]; frame?: { mode; start; end; exclude? }; defaultFrame: boolean }[] }`. Reads `capture.frames`. |
| `ClassicCorrelatedView` | `components/visual/classic/ClassicCorrelatedView.tsx` | `{ stage; capture; outerRefs: { alias; column; range: SourceRange }[]; predicateRange: SourceRange }`. Reads `capture.perOuterRow`. |
| `ClassicGrid` | `components/visual/classic/ClassicGrid.tsx` | `{ columns: { name; type?; origin? }[]; rows: unknown[][]; rowKeys?; total?; truncated?; title; role; expandable?: boolean; onLoadMore? }`. `ClassicTable` stays as a thin wrapper, because `ClassicTables` and the specs use it. |
| `ClassicStageView` | `components/visual/classic/ClassicStageView.tsx` | `{ step: ClassicStep }`. It routes to the join, group, window, correlated or set-op view, or the board, by `ExecutionStage.kind`, then puts the grid tabs underneath. |
| `ClassicPlanLedger` | `components/visual/classic/ClassicPlanLedger.tsx` | `{ plan: PlanNode (C's typed); analyzed?: PlanNode; blockOf(node): string \| undefined; onSelectBlock; onAnalyze }` |
| `ClassicExplainDoc` | `components/visual/classic/ClassicExplainDoc.tsx` | `{ doc: ExplainDoc; stageId?: string; onRefs(ranges: SourceRange[]) }`. Keeps `data-testid="classic-explain"` and the four-question fallback (`ClassicExplain`) when E's doc is missing. |
| `ExactnessMark` | `components/visual/classic/ExactnessMark.tsx` | `{ value: Exactness \| "plan-est" \| "plan-act" \| "parsed"; reason? }`. Keeps the "Executed" text for exact stages, as the specs assert. |
| `ModeSwitch` | `components/visual/classic/ModeSwitch.tsx` | `{ mode; onMode }` (ruled two-state, `role="radiogroup"`) |
| `useEditorSync` | `components/visual/classic/useEditorSync.ts` | `(ranges: SourceRange[] \| undefined, textHash, enabled)`. The one writer to A's editor API. |
| `useClassicLayout` | `components/visual/classic/useClassicLayout.ts` | `(rootRef) → "wide" \| "pane" \| "narrow"` (ResizeObserver on the root; same breakpoints as the container queries) |
| View model (pure) | `lib/visual/classic/viewModel.ts` | `toTimeline(analysis, captures) → TimelineItem[]`, `toCteGraph(analysis, captures)`, `toTree(analysis)`. Pure, no React (guardrail rule). |

### Files D would own

- Edit: `components/VizViewClassic.tsx`, `components/visual/classic/*` (all, including Agent 3's and Agent 4's former files), `components/visual/RowFlowClassic.tsx` (group tints, durations, one-lane mode), `classic-ui.css`, `classic-motion.css`.
- New: the components above, and `lib/visual/classic/viewModel.ts`.
- Tests (new): `src/test/siteClassicTimeline.test.tsx`, `siteClassicStageViews.test.tsx` (join, group, window, correlated with fixture captures), `siteClassicGrid.test.tsx`, `siteClassicViewModel.test.ts`, `siteClassicLedgerIdentity.test.ts`. The last one checks: no `--color-accent` outline in the classic CSS, no `box-shadow` except the strip, no radius above 2 px except dots, no gradient, a `RowCount` on every grid, and `∅` for null. E2E (new): `frontend/e2e/sqlviz-next-ui.spec.ts`, covering the five queries above at 1440 and 390, light and dark, keyboard only.
- Not mine: `pages/QuestionPage.tsx` (A owns the layout; the visualize tab content stays mine through `VizViewClassic`), `lib/vizHistory.ts` (`highlightInEditor`; I need A's replacement), `PlanTree.tsx`, `QueryDiagram.tsx` (shared, read-only; the Diagram tab keeps using it, and I would ask its owner for the dark-mode Controls fix and to drop `transition-all`), `lib/visual/classic/contract.ts` (coordinator), `site.css`, `lib/theme/*`.

### Interfaces D needs

- **B** (`B_INTERFACES.md`, not yet written when this audit ended):
  - `QueryAnalysis` with `blocks: QueryBlock[]` (stable `id`, `kind`, `parentId`, `name`, `range: SourceRange`, `outerRefs`), CTE `dependsOn`, recursive and unused flags;
  - `stages: ExecutionStage[]` in pedagogical order with `blockId`, `kind`, `label`, `ranges: SourceRange[]`, and window specs (partition, order, frame, default-frame flag);
  - the registry `Fallback { code, message }` for every block that is not visualized.
  `SourceRange` must be UTF-16 offsets into the exact visualized text.
- **C**: `StageCapture` as proposed (`exactness`, `reason`, `columns`, `rows`, `rowKeys`, `rowCount`, `truncated`, `verdicts`, `join`, `frames`, `perOuterRow`, `iterations`, `ms`). I also need these:
  - `join` should also return the matched / unmatched **row sets** (capped), not only counts;
  - `perOuterRow` should carry the outer row key and the selection rule text;
  - the typed `PlanNode` with `subplanName`, `cteName`, `parentRelationship`, `estimated { rows, cost }`, `actual? { rows, loops, ms }`.
  Captures are streamed, so the timeline fills progressively (row counts appear as they arrive).
- **E**: `ExplainDoc` sections per stage id, each item with `basis` (the same values as `Exactness`) and `refs: SourceRange[]`. D renders it and E owns all wording. That includes the four-question fallback text in `stepCopy.ts`, which E listed as its file.
- **A**: an editor highlight API, `highlightRanges(ranges: SourceRange[], textHash: string, opts: { primary: number; reveal: boolean }) → boolean` (false when the hash does not match), and `onCursorOffset(cb)` (debounced) for editor-to-step sync. A also owns the question page grid. I need the visualize tab pane to be able to grow (a resizable split), because the design assumes about 510 px is the floor, not the ceiling.
- **Coordinator**: extend `ClassicStep` additively: `block?: QueryBlock`, `execStage?: ExecutionStage`, `capture?: StageCapture`, `ranges?: SourceRange[]`, `explain?: ExplainSection`. `stage` stays for the fallback path.

### Keeping the existing specs passing

These selectors and behaviours stay exactly as they are:

- `classic-viz` with `data-step-index` and `data-step-count`;
- the five `role="tab"` names (Plan Mode keeps "Execution plan" as the tab);
- `classic-step-rail` (button per step, `aria-current`);
- the "Playback controls" group and its button names;
- `classic-sql` with `data-range`;
- `classic-progress`, `classic-explain`, `classic-tables`, `rowflow`, `rowflow-identity`, `rowflow-refining`, `classic-reset`, `classic-loading`, `classic-step-bar` and its four names, `classic-stale-notice`, the Replay, Before and After buttons;
- "Final result (N rows)".

Every `data-step-index` region stays mounted while its panel is collapsed. For a query that B can model, `stages.length` grows: cte3 goes from 3 to about 9. So a spec that hard-codes a step count for a CTE query would change. `sql-practice-release-matrix` and `sql-practice-visualizer-qa` must be checked case by case in stage 2, and any count change must be agreed with F before the spec changes. I found none hard-coded during this audit, but I did not read every assertion.

Bundle: no new dependency for D. All new views sit in the lazy visualizer chunk. Mermaid is no longer needed by the visualizer. The CTE graph is own SVG. Entry budget unchanged (`npm run check:bundle`, run by F).

## Open questions

1. **Step count for CTE queries.** Should the Learning timeline expand every CTE body into steps by default, or keep CTEs collapsed to one row each with "expand"? It affects the spec step counts and the autoplay length. I propose this: expand the CTE that holds the current step, collapse the rest, and have autoplay walk everything.
2. **Plan Mode as a tab or a mode.** Keep the five tabs (spec-pinned) and add the mode switch as an alias, or change the tab list (needs F)?
3. **Flow and Relationships tabs.** Once the structure tree and the CTE graph exist, keep the React Flow diagram as a secondary "Diagram" view or retire it from SQL Practice? It is lazy and shared with the Cinema, so retiring it saves nothing in the entry bundle.
4. **Group colours.** May the visualizer drop the six `--cx-g*` hues for heat tints plus printed keys (my recommendation), or should the theme owner add a categorical palette to `derive.ts` for all presets?
5. **Pane width.** Will A's `IdeLayout` let the visualize pane grow to 40rem or more on desktop (two-column stage), or must the design assume about 510 px?
6. **The "New here?" toast** covers the visualizer for every anonymous visitor (D-18). Who owns it?
7. **B-14 hotfix.** The window bug shows learners a wrong step today. Should it ship before the rest of stage 2, as B suggests? If yes, the visualizer needs no change for it: the window step appears through the existing board.
