# Phase 4B, Agent D: rendered review of /dashboard, /learn (hub, path, topic) and /daily

Scope: `pages/LearnPages.tsx` (dashboard and lesson page), `pages/LearnHubPages.tsx`, `pages/DailyPages.tsx`, `components/dash/**`, `components/learn/**`, `components/daily/**`, `components/daily-motion/**`. Built to a private dist (`dist-d`, a temporary copy of `build-site.mjs` and the site vite config, both deleted afterwards), served with `scripts/serve-dist.mjs dist-d --port 5513`, driven by real system Chrome (`channel: "chrome"`, `serviceWorkers: "block"`).

Screenshots: 96 full-page PNGs in `/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/shots-d/`, named `<route>-<d|t|p>-<dark|light>-<on|reduced>-<empty|seeded>.png`.
Routes: `dashboard`, `learn`, `learn_path_data-engineer`, `daily`. Viewports: `d` 1440x900, `t` 820x1180, `p` 390x844. `light` is paper. `on` is motion on (the page was scrolled through so every first-view effect had played), `reduced` is `reducedMotion: reduce`. `empty` is no stored progress, `seeded` is 38 questions (31 solved), 34 Daily lessons done on the engineer path, 121 active days over 26 weeks with kept counts for the last 55, 9 Python passes, 3 notes read, a bookmark and a goal of 5. The help onboarding dialog was dismissed through its own storage key so it does not cover the page.
Machine result for all 96: horizontal overflow 0 px on every one (including 390), console errors and hydration warnings 0 on every one.

A claim below that says "seen" refers to one of those files. The last tiny CSS change (the dividers between the readings on /daily are now `lg` only) was made after the screenshots and was checked by rebuild, not re-shot.

## What I saw and what I changed because of it

### /dashboard (instrument panel on a ruled sheet)
Seen: `dashboard-d-light-on-seeded.png`, `dashboard-d-dark-on-empty.png`, `dashboard-t-dark-reduced-seeded.png`, `dashboard-p-light-on-empty.png`.
- Layout: a 7/5 split at the top. Left, "learner.today actions" in schema notation, a 7 rem mono figure (`1/5`), a heat bar, the goal select, the buttons. Right, "Your readings": five captions with mono figures on rules (streak, XP with a flat fill, due, SQL solved, Daily Learning). No box, no icon, no ring, no gradient blob. Then one heavy rule per section.
- Heat strip: seven ruled rows (Mon to Sun) by 26 week columns. A day is a bar standing on its row's rule. Its height is the step (hairline, 25, 50, 75, 100 percent) and the colour is steel, ember, hot. Today is outlined. Legend, totals line, month labels, per-weekday totals at the right, `(121 active days)` footer. The text equivalent is a table (one row per week, one cell per day, words for "active" and "not yet") inside a `sr-only` div.
- Next action: one wide line (mono key, 28 px title, detail, a bone chamfer "Go" block) with the other actions as ruled rows under it.
- Skill mastery: ten rows, each a link, a four-step glyph plus the status word, a `HeatBar` with `done/total`, the evidence sentence. `(10 skills)`.
- Everything else (revision, projects, recommended notes, bookmarks, achievements, missions, concept progress, study modules, today's challenges, weak spots) is ruled rows with `(N rows)` footers. The three-column row is 5/4/3, not equal.
- Fixed after looking:
  1. Full-page width was 1634 px on a 390 px screen, 1906 on 1440. Cause: the `sr-only` class on a `<table>` does not clip it (a table ignores width and overflow). Wrapped it in a `sr-only` div.
  2. Two side-by-side sections had misaligned heavy rules and no gap above them (a `:first-child` margin rule hit the first sheet inside each grid). Replaced with a `.df-grid` wrapper.
  3. `.df-cell` collided with an existing global rule in `site.css` (a pop animation on the calendar cells). Renamed mine to `.df-day`.
- Rejected on sight: the Phase 4 `TopicBubbles` cloud (pill bubbles), `DashStatDeck` as boxed depth cards, the welcome gradient card, the 7-bar "this week" chart (the strip replaces it, its last column is this week), the `ProgressRing`, the icon-tile "Study modules" cards.

### /learn (editorial index)
Seen: `learn-d-dark-on-empty.png`, `learn-d-light-on-seeded.png`.
- Hero: serif display title at up to 76 px in an 8/4 split; the right column is the resume block (heavy rule, mono key, not a card). Counts are a ruled text line. "Jump to" is underlined mono links, not pills.
- Paths: four large entries in an index margin grid (11 rem margin, then the entry). The margin holds the real size (30, 55, 90, 90 lessons) in a 56 px mono figure with hours planned; the title is serif at 48 px; the right column is the reading (heat bar, sentence, next lesson). The title link stretches over the entry. No tile, no icon, no equal card row.
- Topics: a plain ruled toolbar (search, subject as text tabs with a 2 px bone rule, three selects), then 12 ruled rows: schema-notation subject and a level glyph with its word on the left, title, description and resource counts in the middle, status word with glyph and duration on the right. `(178 topics)` footer, "Show 12 more".
- Roadmap: ruled phase rows keyed by the day range, heat bar and status word. Practice: a 7/5 split of ruled rows and the guided projects list. Resources: a two-column ruled index with real counts, no icon tiles.
- Path page (`learn_path_data-engineer-*`): serif title, ruled facts line, next lesson block on the right, then ruled sections hung from the same margin (objectives, prerequisites, modules as button rows keyed by day range, notes, practice, final project). Topic page: serif title, ruled blocks, a narrow aside for learning order.
- Fixed after looking: a module's day range wrapped to two lines ("Days 91 to / 100"); the column is wider and `.ln-fig` does not wrap.

### /daily (route map)
Seen: `daily-d-dark-on-seeded.png`, `daily-p-dark-on-seeded.png`, `daily-d-dark-on-empty.png`.
- Today: a ruled block with the day number as a 56 px mono figure in the margin and the serif title. Programme readings are a one-line `dl` (six readings, hairline dividers on wide screens), not stat boxes. The percent figure is the single "0%" in the "DataForge Daily Learning" region (the unit test relies on it).
- The map: one continuous 3 px track down the page, a node per phase (square, chamfered, filled when done, ember and larger when current), phase names in the serif at up to 40 px, and each phase's days as ticks standing on a baseline. A done tick is full height and ember, in progress is half and steel, revision due is three quarters and hot, not started is a 4 px stub. The current day has an outline and a "You are here: Day 35" line. The lit part of the rail is how far the phase is done. Legend printed.
- Ticks are skipped by keyboard and screen reader (`aria-hidden`, `tabindex=-1`) and are click or tap targets with a title. The same days are links in "Day-by-day roadmap", and each station has its own "Continue Day N" link, so nothing is hover only.
- The rest is ruled: path choice as two columns with serif names, revision rows, the roadmap as ruled accordion rows with day-number rows and mono status words (keeping the opacity overlay hover, no background-colour transition), the calendar with a mark inside every state (tick, R, play, dot), study time as readings and heat bars.
- Fixed after looking: not-started ticks were 1 px and invisible, so an empty phase looked like a bare line. They are a 4 px stub in the strong hairline colour.
- Rejected on sight: the Phase 4 journey (a bordered card per phase with a curved connector), the ring and six stat cards, the glow hero with the pulsing dot, the pulsing calendar cells.

## The 8-point checklist (direction section 12), for these routes

1. Logo hidden, still identifiable: pass. The chamfer (Go block, buttons), `(N rows)` footers, schema-notation captions, serif titles over mono figures carry it (see the dashboard and learn shots).
2. Zero `rounded-xl` cards and no icon in a tile: pass for the three routes. A grep of my owned files (pages, `dash`, `learn` except `WorkspacePractice.tsx`, `daily`, `daily-motion`) finds no `rounded-xl|2xl|lg|md|card`, no `bg-accent` action, no gradient or glow class; two `rounded-full` remain on purpose (the numbered step circle of the lesson page). The Daily lesson page (`/daily/day/N`, `LessonUi`, `LessonWorkspace`, `StudyTimer`) got a mechanical pass only (radius classes removed, ember buttons made bone, hint panel and resume banner made hairline); it was not re-shot, because it is a tool screen and not one of the four reviewed routes. Left alone: `WorkspacePractice.tsx` and `LearnUi.tsx` (below).
3. No three-up equal card row, no shared section layout between the three routes: pass. Dashboard = readings and strip on a ruled sheet. Learn = index margin with hung sections. Daily = one vertical track with stations. The only three-column row (dashboard lists) is 5/4/3 and has no boxes.
4. Ember only for earned or changed state: pass. Ember is the done tick, the lit rail, the XP fill, heat steps 3 and 4. Buttons are bone, links are ink and underlined, focus is the global bone ring.
5. Every colour-coded value has a non-colour cue: pass. Heat strip: bar height, per-weekday and printed totals, a table. Ticks: height, the printed station count, the "you are here" line. Skill rows: glyph steps and the status word. Topic status: glyph and word. Calendar: a mark in each cell. AA contrast comes from the tokens (A's 220 checks); I added no new colour pairs.
6. Keyboard, touch, screen reader: pass for these routes (checked by Playwright selectors for the e2e contracts, see below). The route map's ticks are decorative by design and have equivalents.
7. Reduced motion gives complete final layouts: pass. `reduced` shots show the strip, the lit rails and all fills complete. The only motions are the first-view strip reveal (clip-path), the rail draw (transform), the DashCount and DashFill (existing), all armed only below the fold after hydration and all off under the system setting and the in-app switch. Nothing loops. The CSS test for `dash.css` and `route.css` enforces the pose rules.
8. Budgets: no horizontal scroll at 390 on any of the four routes in either theme, motion on or off, empty or seeded (0 px, 96 of 96). No console errors or hydration warnings (0 of 96). Entry and CLS numbers are in the final report.

## Things not fixed, or not verified

- `WorkspacePractice.tsx` (`WorkspacePracticeBlock`, `LinkedExerciseList`, `PathWorkspaceStep`, `NextQuestionLink`) is imported by pages owned by Q, L and S and has its own test (`siteWorkspaceLinksUi`). I did not restyle it: it still draws a bordered Card and rounded rows on the topic page ("Practise in the workspace") and the path page. S or whoever owns those pages next should restyle it with the ledger rows.
- `components/dashboard/DashboardPanels.tsx` is no longer imported by anything. It is dead code from the old dashboard; I did not delete it (not my path in the ownership table).
- `LearnUi.tsx` (`LevelBadge`, `Minutes`, `BookmarkButton`) is S's; `LevelBadge` is still a `rounded-full` pill and is no longer used by my pages. `BookmarkButton` is.
- The lesson page `/learn/:slug` got a light restyle only (serif title, hairline exercise panel, ink links), no composition change.
- Firefox and WebKit were not run. Real device icons were not touched.
- The `siteDailyPhase2Ui` "failed checks reach the Mistake Notebook" cases failed once while about 29 vitest processes of other agents were running (Monaco's textbox did not appear in time). They pass in the later run (22 files, 5,467 tests passed, 2 skipped).

## Numbers (private build `dist-d`, `measure-motion.mjs --url ... --runs 5`, machine on battery at 85 percent, Low Power Mode off, other agents running)

| Route | Profile | LCP ms | CLS | Frame p95 ms | Late frames | GSAP |
| --- | --- | --- | --- | --- | --- | --- |
| /daily | desktop | 744 | 0.018 | 16.8 | 1 | not requested |
| /daily | mobile (4x CPU) | 588 | 0.0106 | 16.7 | 2 | not requested |
| /dashboard | desktop | 212 | 0.0127 | 16.8 | 1 | not requested |
| /dashboard | mobile | 352 | 0 | 16.8 | 7 | not requested |
| /learn | desktop | 196 | 0.0001 | 16.7 | 1 | not requested |
| /learn | mobile | 296 | 0 | 16.8 | 1 | not requested |

`/daily` desktop frame-time p95: Phase 4 baseline 33.3 ms, Phase 4 after the opacity fix 16.7 ms, now 16.8 ms (1 late frame). The hover tint on wide targets stays an opacity overlay (`df-hov`, `ln-row`); there is no `background-color` transition on any wide hover target in the new code, and `siteDashMotionUi` still asserts it. Raw results: `scratchpad/motion-d.json`.

Entry bundle of that build (it contains every agent's work in the tree at the time, so it is not mine alone): `site-*.js` 3,725,559 B raw, 1,115,095 B gzip; `site-*.css` 192,596 B raw, 34,368 B gzip. Agent A's stage 1 figures were 3,722,406 / 1,108,664 (JS) and 165,682 / 29,174 (CSS). Combined growth since stage 1 across all agents: JS +3.2 KB raw, +6.4 KB gzip; CSS +26.9 KB raw, +5.2 KB gzip. I cannot split it by agent without separate builds.
