# DataForge visual direction: "the forged ledger"

Design quality gate, step 1: the proposal. Written before any implementation of the anti-slop revision. Reviewed against the owner's avoid-list, the Awwwards reference and the current UI (section 9).

## 0. Honest starting point

What DataForge looks like today (read from `site.css`, `tailwind.config`, the Phase 4 screenshots):

- Dark navy surfaces with a teal accent, an indigo "brand" blue and a violet secondary. That palette is interchangeable with a thousand developer-tool sites.
- Inter everywhere, including headlines. Rounded cards (`rounded-xl` with a border) are the unit of almost every page: 7 to 10 per page file on Home, Learn, Questions and Projects.
- Pills and badges as decoration (the hero pill "SQL · Python · Analytics · Data Engineering", topic bubbles, stat cards).
- Phase 4 added motion on top of that skin (concept pills, depth cards, a sticker wall of rounded tiles). The motion works, but several pieces are exactly what the new brief rejects: pill bubbles, boxed stat cards, tilting rounded cards. They were motion on a generic surface. This revision changes the surface and keeps only the motion that communicates something.

What is already distinctive and stays: the anvil-of-rows logo mark (not recoloured in this revision, see decisions), the product itself (real SQL on real data in the browser), the original query visualizer, and the row as the thing the product is about.

## 1. The idea

DataForge teaches people to turn rows into answers. The visual identity is built from that and from forging:

- **The row is the graphic unit.** Rules, strips and bands, not boxes. A ruled sheet, a result set, a ledger. Hairlines separate; space groups.
- **Heat is progress.** Raw is cold steel. Work heats it. Mastery is ember to white-hot. One accent colour (ember) carries all progression, activity and "this is yours" signals. Nothing else glows.
- **Editorial, not dashboard.** Large serif headlines, a hanging index column (01, 02, 03), asymmetric grids, long measure text next to wide empty margins. Reads like a well-set technical book, behaves like a tool.

Recognisable without the logo because of four things together: a warm charcoal and bone palette with a single ember; a high-contrast serif for display next to a mono used for all data and numbers; ledger rules and hanging row indices as the layout skeleton; and heat as the one progress encoding.

## 2. Colour

Replace the blue/teal/violet system. Same token names (so every page re-skins), new values. Contrast pairs are tested in CI (WCAG AA for text, 3:1 for UI).

| Token | Dark (default look) | Light ("paper") | Use |
| --- | --- | --- | --- |
| surface | warm charcoal `17 16 15` | bone `246 242 234` | page |
| surface-raised | `25 23 21` | `252 250 245` | panels, editor frames (used sparingly) |
| surface-overlay / soft | `34 31 28` / `46 42 37` | `238 233 222` / `226 220 207` | menus, hover rows |
| ink | bone `238 232 220` | charcoal `28 25 22` | text |
| ink-muted / faint | `176 168 154` / `138 130 117` | `82 76 66` / `110 103 92` | secondary text (AA checked) |
| border | `rgba(238,232,220,0.12)` | `rgba(28,25,22,0.14)` | hairlines |
| accent (ember) | `255 111 49` | `190 58 8` | the only brand accent: actions, progress, active |
| accent-hot | `255 190 120` | `214 96 20` | the white-hot end of the heat scale |
| steel (replaces secondary) | `132 156 172` | `62 88 104` | cold end of heat, secondary data series |
| success / warn / danger / info | kept semantic (green, amber, red, steel-blue), desaturated to sit on charcoal | | feedback only |

Heat scale (a real ramp, used for progress fills, activity strips, difficulty): steel `132 156 172` → ember `255 111 49` → hot `255 190 120`. Never a rainbow, never a purple gradient.

Removed from decoration: indigo `brand` blue, violet, teal. The `brand` token stays only so the existing logo keeps its colours.

## 3. Typography

| Role | Face | Where |
| --- | --- | --- |
| Display | Instrument Serif (regular and italic), self-hosted, large sizes only | home and section headlines, big figures, page titles on editorial routes |
| UI and prose | Inter (kept) | navigation, forms, lesson text, workspaces |
| Data | JetBrains Mono (kept), tabular numerals | every number that is a measurement, row indices, SQL, results |

Rules: display serif never below 28 px; italic serif for one emphasised word per headline, not more; tracking tight on display, wide caps on the small mono labels; a strict scale (the existing `text-display ... text-label` tokens, re-pointed). Fonts self-hosted as subset woff2 with `font-display: swap` and size-adjusted fallbacks (removes the Google Fonts render-blocking request, UX-007, and the font-swap layout shift seen on the Python page).

## 4. Layout and grid

- 12 columns. The leftmost 2 columns on editorial routes are the **index margin**: hanging numerals, section labels and annotations live there. Content starts at column 3. On phones the margin collapses above the content.
- Asymmetry on purpose: headline spans 8 columns, copy 5, figures bleed to the edge. No centred hero, no three equal columns.
- Hairline rules (1 px) full width between sections; no section is a box. Rounded corners are 2 px or none; the only large radius left is on the code editor frame and modals.
- Whitespace is the divider: at least 6 rem between sections on editorial routes, 2.5 rem on working routes.
- Density follows purpose: editorial on Home, Learn, Project Lab; instrument on Dashboard and Progress; tool on SQL, Python and workspace screens.

## 5. Motion language

Each motion has a job. If it has no job it is not built.

| Motion | Job |
| --- | --- |
| Rows enter one by one (stagger by row index, 18 ms apart, capped) | shows that a result is a set of rows |
| Rules draw across on first view | marks a new section, direction of reading |
| Heat: fills warm from steel to ember as value rises, once | progression and mastery |
| Settle: a changed value ticks down into place (mono figures roll) | a number changed because you did something |
| Strike: a correct answer presses the result row into the ledger (a 160 ms compress and ember flash), a wrong one nudges it | verdict, tied to the real result |
| Rail: pipeline edges carry small row markers along real stage order | data flow, only while a pipeline is in view |

Durations: the existing everyday tokens (100 to 280 ms) for UI, the cinematic tier (320 to 1200 ms) for scene moments only. Nothing loops, nothing is on during typing or a running query, reduced motion removes all of it and leaves final layouts. GSAP only where ScrollTrigger earns it (home story, ledger rules, Project Lab plates); everything else CSS.

## 6. Signature interactions (original implementations of the reference's language)

The reference lists bubble hover, sticker wall, gallery scroll, interactive navigation and a footer interaction. Only the ideas are used.

1. **Lens (bubble hover).** On Home, concepts (JOIN, GROUP BY, window, idempotent load) are big serif words. Hovering or focusing one opens a circular lens at the word showing the concept as a tiny live row diagram (two strips merging, rows collapsing into a total). The bubble is a magnifier with content, not a pill. Keyboard focus and tap open it; the text description is always in the DOM.
2. **Stamps (sticker wall).** Achievements are ink stamps pressed onto a ruled sheet: slightly rotated, imperfectly registered, earned ones inked in ember, locked ones as dotted outlines. Real earned data. Hover lifts a stamp and shows the date and rule it was earned for.
3. **Plates (gallery).** Project Lab is a horizontal rack of drawing plates. Each plate is that project's actual pipeline drawn large (not an icon), numbered "Plate 07", width proportional to task count. Native scroll with snap; stacked vertically on phones.
4. **Ledger scroll.** On long editorial pages the hanging index numeral stays in the margin while its section scrolls, and the section's rule draws in. It teaches structure, no pinning.
5. **Heat strip.** The dashboard's activity history is one wide strip of 26 weeks of rows coloured by the heat scale, not a card of numbers.

## 7. Route by route

| Route | Direction | Will deliberately not be |
| --- | --- | --- |
| Home `/` | Editorial manifesto. 8-column serif headline with one italic word, a live result-set hero that builds itself from real Northwind rows (rows enter, one gets struck), the five-step story as five different compositions on a shared ledger rule (SQL: row strips filter; Python: a trace column with values; warehouse: a fact and dimension join; insight: a chart drawn from the same rows), concept lenses, the stamp sheet, a plain footer line with one interaction (the logo's rows spread on hover) | a centred hero, a pill row, three equal feature cards, a gradient |
| Dashboard `/dashboard` | Instrument panel on a ruled sheet. Big mono figures with captions on rules (no boxes), the heat strip, skill mastery as a ledger of rows with heat fills, next action as one wide line | stat cards, bubbles, rings, donuts |
| Learn hub and topics | Editorial index: paths as large numbered entries in the margin grid, topics as a ruled list | a card grid of identical tiles |
| SQL question list | A ledger: ruled rows with number, title, concept in mono, difficulty as a three-step heat glyph, solved as an ember stamp tick. Filters as a plain ruled toolbar | 150 rounded cards |
| SQL practice and Python practice | Quiet and focused: flat surfaces, hairline panels, ember only for Run and verdicts, the strike on correct. Original visualizer untouched | decoration around the editor, glow, motion while typing |
| Daily learning | A route map: one continuous row track for the programme, phases as stations with serif names, days as ticks that warm as they are done, the current day marked. The line draws on first view | a card per phase |
| Project Lab | The plates rack. Expressive, large, each plate unique in width and pipeline | uniform rounded cards, mini icons |
| Navigation | Sidebar kept (it works), re-set with hairlines, mono numerals for groups, ember active marker as a 2 px rule; header reduced to wordmark, search, help, theme | glass, glow, pill nav |
| Workspaces, mock interview, labs, admin | Pick up the tokens only (colour, type, hairlines). No editorial treatment | forced Home styling |

## 8. What will deliberately NOT be used

Purple or blue gradients; glassmorphism; glowing borders and neon; orbs, blobs, particles, grain overlays for their own sake; three equal feature cards; centred hero; pill rows and decorative badges; stock or AI illustration; 3D objects; parallax backgrounds; animated gradients; marquee text; confetti; any loop that runs while the user is working. Icons only where they carry meaning (the Icon set stays for navigation and controls, not as section ornaments).

## 9. Review of this proposal (against the brief, the reference, the current UI)

Checked, and what was changed because of it:

- **Against the avoid-list:** the first draft of the home page used icons beside each story step and a card per concept. Both removed: steps are different compositions on one rule, concepts are typographic. The stamp sheet risks "sticker novelty"; kept only because it carries real earned data and answers the reference's sticker wall.
- **Against the reference:** the reference's strengths are tactile, playful interaction (bubbles, stickers, galleries) in service of a bootcamp's personality. DataForge's personality is rigour and craft, so the same families of interaction are expressed as lens, stamps and plates. Nothing is copied: no layout, copy, palette or asset. Only technique names were readable from the reference (the fetch returned names and credits, not code or timings), so this is inspired by its categories, not its mechanics.
- **Against the current UI:** colour tokens keep their names so all ~60 pages re-skin without edits; pages with hard-coded colours or `rounded-xl` card grids are found by a scan and fixed on the editorial routes only. Risks: contrast (tested), the logo's indigo on the new warm palette (decision below), and 3 to 4 pages with many hard-coded accent classes.
- **Risk of "different template, same sameness":** mitigated by the rule that each editorial route has its own composition and that working routes stay plain.

## 10. Decisions for the owner

1. **Logo recolour.** Today the mark uses the indigo brand and ember. The new palette suggests an ember and bone mark. Not done in this revision unless you say so (it is your released brand).
2. **Default theme.** Dark stays the default look; light becomes "paper". Say if you want paper as the default.
3. **Serif display** (Instrument Serif) is an OFL font added as a dependency. Alternatives with a similar role exist; this one is the proposal.

## 11. Acceptance

Rendered review after implementation at 1440, 820 (tablet) and 390 (phone), light and dark, reduced motion on and off. Reject any section that looks interchangeable; check the "logo removed" test by screenshotting Home and the dashboard with the mark hidden. Contrast tests pass; entry-chunk growth stays under 25 KB gzip; no regression on the Phase 4 measurements; reduced motion and keyboard paths unchanged.

## 12. Amendments after the independent review (these override sections 1 to 11 where they differ)

The reviewer's verdict: the warm charcoal, bone, orange, serif and numbered-rules kit is itself a current template, and most of the site would only be re-skinned. Accepted changes:

**Identity devices taken from the product itself (SQL and the anvil mark), replacing generic editorial tropes**
- **Chamfer.** One 45 degree cut corner from the anvil mark replaces rounded corners on buttons, panels, tags and the active-nav notch. Global radius token goes to 0 to 2 px; large radii are removed everywhere, not only on editorial routes. The icon-in-a-tile pattern is deleted on Home, Dashboard, Learn, Questions and Projects.
- **psql footer.** Lists end with `(23 rows)`, empty states read `(0 rows)`, verdicts read `ROWS MATCH 5/5`.
- **Schema-notation eyebrows.** `orders.total  numeric`, `-- 02  WHERE` replace tracked-caps labels like "THE PATH". No invented "01 02 03" ornaments.
- **Row-ID gutter.** The hanging margin shows real keys (Northwind order ids, row counts), not decoration. The italic-word headline trope is dropped.
- **NULL glyph** `∅` for missing data; **typed column headers** (`#`, `Aa`, date glyph) reused as section markers; **tally** strokes for counts under 5; **rule weights**: a 3 px heavy rule above sections, 1 px between rows, used consistently.

**Colour roles**
- Ember means "rows you changed or earned" only: progress, earned state, strike on a correct result. It is not the Run or primary button (bone on charcoal in dark, charcoal on bone in paper) and not the active-nav colour (a bone 2 px rule). Correct and wrong verdicts use green and red plus a text and glyph cue, never ember versus amber.
- Every colour-coded value (heat, difficulty, verdict) also has a non-colour cue: fill length, number, glyph or pattern. The hot end of the ramp is checked on paper.
- The logo mark is recoloured to bone and ember through its tokens (one-line revert) so the site does not carry an indigo mark on an ember palette. Owner can revert.

**Shell and layout**
- `/` uses a full-bleed landing shell (sidebar collapsed by default there); working routes keep the sidebar, re-set with hairlines.
- No two routes share a section layout; no three-up equal card rows anywhere.

**Interaction changes**
- **Stamps:** no rotation or fake misregistration. Show earned stamps plus one unrotated "next" stamp; a new learner sees one invitation, not twelve dotted outlines.
- **Lens:** meets WCAG 1.4.13 (dismissable with Escape, hoverable, persistent until dismissed), tap toggles, `aria-describedby`, no interactive content inside, collision-aware placement so it never covers siblings. Text description always in the DOM.
- **Rail markers:** run once on entering view, never loop.
- **Plates:** a ruled list (search, filters, status, today's behaviour) is the default; the rack is an enhancement behind a view toggle. The scroll region has `tabindex="0"`, an accessible name and a visible focus ring.
- **Rules and scroll effects:** CSS scroll-driven animation or IntersectionObserver where possible. GSAP only on Home, lazy.

**Fonts:** Instrument Serif subset to the glyphs used, one preloaded file, size-adjusted fallback so no layout shift.

**Build order (strongest first):** tokens, chamfer, hairlines, type; the SQL question ledger; the Home result-set hero with the strike; the dashboard ruled sheet with heat strip; plates with the list default; lens; stamps last.

**Rendered-result checklist (pass or fail):**
1. Logo hidden, Home and Dashboard still identifiable by chamfer, psql footer and type.
2. Zero `rounded-xl` cards and no icon-in-tile on any route.
3. No three-up equal card row, and no two routes share a section layout.
4. Ember only for earned or changed state; the Run button is not ember.
5. Every colour-coded value has a non-colour cue; AA contrast holds in dark and paper.
6. Lens and stamps work by keyboard, touch and screen reader; nothing is hover-only.
7. Reduced motion gives complete final layouts; nothing loops; nothing animates while typing or running a query.
8. Budgets: entry gzip growth under 25 KB, no font layout shift, no horizontal page scroll at 390 px.
