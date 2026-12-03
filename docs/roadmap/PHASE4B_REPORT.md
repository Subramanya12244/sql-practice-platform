# Phase 4B: the forged ledger, integration report

Branch `phase4b/forged-ledger` (base `c9941e0`, the deployed Phase 4). Not committed, not deployed. Direction: `PHASE4_DESIGN_DIRECTION.md` (section 12 = amendments after the independent review). Per-area reviews: `PHASE4B_HOME_REVIEW.md`, `PHASE4B_DASH_REVIEW.md`, `PHASE4B_PRACTICE_REVIEW.md`, `PHASE4B_PROJECTS_REVIEW.md`, `PHASE4B_SHELL_REVIEW.md`. Design system guide: `PHASE4B_DESIGN_SYSTEM.md`.

## What changed

- **Identity:** warm charcoal and bone (dark), paper (light); one ember accent that means "earned or changed" only; steel-to-ember-to-hot heat ramp with a non-colour cue on every use. Serif display (Instrument Serif), Inter for UI, mono with tabular numerals for data. 45 degree chamfer from the anvil mark instead of rounded corners (radius 1 to 2 px everywhere). 3 px heavy rules and 1 px row rules. `(N rows)` footers, `-- label` eyebrows, `∅` for null, real keys as margin gutters.
- **Home:** full-bleed shell, asymmetric 12-column grid, a live result set from real Northwind rows (one row struck), five different story compositions, a concept lens, earned stamps plus one "next" stamp, a plain footer.
- **Dashboard, Learn, Daily:** ruled instrument sheet with a 26-week heat strip; editorial Learn index; Daily route map.
- **Questions and practice:** the 150 questions as a ruled ledger; flat, quiet SQL and Python screens; the "strike" on a correct result with a text cue (`ROWS MATCH`); Monaco re-themed to the palette.
- **Project Lab:** ruled list by default, plates rack behind a toggle, restyled pipeline pages.
- **Shell and everything else:** hairline sidebar with a bone active rule and mono group numerals, flat header, every other route de-carded (no `rounded-xl`, no icon tiles, no pills; ember buttons and links replaced). Logo mark recoloured to bone and ember (revert: `USE_BRAND_BLUE = true` in `BrandMark.tsx`).
- **Fonts:** self-hosted subsets; the render-blocking Google Fonts request and its CSP origins are gone.

## Results

- `tsc` and `eslint src` clean. Full Vitest: 230 files, 9,323 passed, 10 skipped, 0 failed.
- Production build and prerender check pass (1,159 pages).
- Playwright on the built site (desktop and mobile): ux-redesign, daily, learn-hub, smoke, brand, a11y-basics and motion specs: 176 passed, 0 failed. The earlier broad run's other specs (projects-lab, sql-practice visualizer, help-mobile, prod-smoke) were run by the area agents and in the first integration pass; the final tree was not re-run on all of them.
- Entry chunk, measured on the integrated build: JS 3,725,159 B raw, 1,115,074 B gzip (deployed Phase 4: 1,108,506 B gzip, +6.6 KB); CSS 191,772 B raw, 34,217 B gzip (deployed: 27,124 B gzip, +7.1 KB). Combined about +13.7 KB gzip against the 25 KB budget. GSAP is still only in lazy chunks (Home story and project pipeline pages).
- Layout shift (agents' runs): 0 to 0.0012 on home, learn, questions, practice and projects at 1440, 820 and 390, with fonts held back 1.5 s. `/dashboard` 0.013 and `/daily` 0.018 at 1440 (hydration, unchanged from before).
- No horizontal scroll at 390 px in any screenshot the agents took (over 600 images). The agents' reviews apply the 8-point checklist per route.
- **Not comparable:** LCP and frame times after this phase. The machine was on battery in Low Power Mode when I integrated. The `/daily` frame check by the dashboard agent (p95 16.8 ms, Low Power Mode off) held.

## Fixes made during integration

- Leftover ember and gradient in the shared UI primitives (radio card, switch, accordion, badge, skeleton) replaced with ink.
- `WorkspacePractice` card and the "next unsolved question" link restyled (ink, ruled rows).
- Sidebar group numerals moved beside the buttons so the button text and accessible name stay "Learn" in every tool.
- Home entrance shortened from 2.14 s to about 1.1 s (hero tier); the motion spec allows 1.2 s for `/` only.
- Updated, on purpose: `motion.spec` (home budget; accordion indicator; reduced-motion and stored-progress checks retargeted to routes that still have those elements), `siteBrandMark`, `siteBrandAssets` (theme-color only), `brand.spec` (new mark colours), the practice, projects, dashboard and home motion tests (cards, bubbles and stickers became rows, lens and stamps).

## Not verified or not done

- Firefox, WebKit, a real phone, a real screen reader.
- Device icons (favicon, apple-touch, manifest) and manifest theme colour are still the blue brand. The `theme-color` meta is updated.
- Dashboard heat strip only has per-day action counts for the last 60 days; older active days show as step 1 (a footnote says so).
- Project plates render client-side (the 12 project files load when plates are first opened); the list is prerendered.
- Career planner and the two analytics pages keep some boxed panels and 3 to 4 up grids of figures (checklist point 3 only partly met there). The Python practice index keeps boxed stat cards. The project-complete confetti is still a canvas particle burst (recoloured).
- `PipelineNode`, `Bubble`, `Sticker` and `components/dashboard/DashboardPanels.tsx` are now unused in production (dead code).
- A few Submit-banner strings still read `1 rows (exp 75)`.
- `help-tours.spec` only runs against the dev server.

## Decisions for the owner

1. Deploy Phase 4B? (Phase 4 is already live.)
2. Keep the recoloured logo mark, or revert it (one line)?
3. Regenerate the favicon, apple-touch icon and manifest icons in the new palette?
4. Paper as the default theme instead of dark?
