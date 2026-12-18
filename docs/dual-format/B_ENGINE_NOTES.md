# Dual-format library: engine notes (Agent B)

Contract: `docs/roadmap/DUAL_FORMAT_CONTRACT.md`. Paths below are under `frontend/src/site/` unless they start with `frontend/` or `docs/`.

## Preview flag (H: read this first)

- **`VITE_DF_DUAL_PREVIEW=1` at build time** serves and prerenders every handwritten note file, `draft` and `review` included, with a visible banner ("Under review, not yet published" / "Draft, not yet published") and `noindex`. Use it for QA only:
  `cd frontend && DF_DIST=dist-site-h VITE_DF_DUAL_PREVIEW=1 node scripts/build-site.mjs && node scripts/serve-dist.mjs dist-site-h --port 4318`
- Vite inlines the flag into both the client and the SSR bundle, so prerender and hydration agree. There is no other flag (no `process.env` reads).
- **Default and deploy builds never include draft or review notes.** Without the flag `DUAL_PREVIEW` is `false`: only `published` notes are prerendered, served by the route loader, listed by `hasPublished`, or given `formats` in the index. Guarded by `frontend/src/test/dualEngine.test.ts` ("default builds serve and prerender only published notes", and a scan of `dist-site/handwritten/**` for the preview banner). Never set the flag in CI or deploy.

## Public API

`lib/dual/hrefs.ts` (pure, sync)
- `printedHref(sourceId: string): string | null`: the existing printed page, same rules as the Knowledge Library adapters: `/notes/<slug>`, `/concepts/<slug>`, `/learn/<slug>`, `/patterns/<slug>`, Daily via the curriculum (`/daily/day/<n>`, `/daily/<path>/day/<n>`), `/mindmaps/<slug>`, shortcut categories `/shortcuts#sc-<cat>`, shortcut pages `/shortcuts/<slug>`, `/cheatsheet`.
- `handwrittenHref(sourceId): string` → `/handwritten/<type>/<ref>`; `bothHref(sourceId): string` → `.../both`.
- `parseSourceId(id): { type: HwSourceType; ref: string } | null`, `sourceIdOf(type, ref)`, `SHORTCUT_PAGES`.

`lib/dual/registry.ts` (import only from lazy chunks or via `await import()`)
- `hasPublished(sourceId): boolean` (sync; preview: any note file), `statusOf(sourceId): "published" | "review" | "draft" | null` (sync), `listAvailable(preview?): string[]`.
- `loadHandwritten(sourceId, preview?): Promise<HandwrittenNote | null>`: one lazy chunk per note; null for unknown ids, missing files, a file whose `sourceId` does not match its path, and unpublished notes (outside preview).
- `DUAL_PREVIEW: boolean`, `servable(status, preview?)`, `handwrittenPaths(preview?)`, `handwrittenPageData(type, ref, both)`, `loadAllHandwritten()`, `buildDualStatus(notes)`, `handwrittenModules`, `handwrittenPath(type, ref)`.
- Sync status comes from `content/klib/generated/dual.json` (`{ published: string[], preview: { [sourceId]: "draft" | "review" } }`), written by `npm run klib:index` from the note files.

`lib/dual/toVisualNote.ts` (pure)
- `hwToVisualNote(n: HandwrittenNote, opts?: { subject?: KlibSubject; printedHref?: string; printedTitle?: string }): VisualNote`. NoteId `handwritten:<type>:<ref>`, kind `"handwritten"`. Sections map 1:1 (id, heading, kicker, tone, layout); `example` blocks expand exactly like concept-note examples (title, sample data, code with walkthrough annotations, `OUTPUT_LABEL` provenance, illustrative note); then "Quick revision" (takeaways) and "Printed version" (link). `related` is empty (the printed link is already a section; the PDF would repeat it).
- Also `exampleBlocks(ex)`, `subjectOfSource(sourceId)`, `SOURCE_TYPE_LABEL`, `HW_REVISION_ID`, `HW_PRINTED_ID`.

`lib/dual/formats.ts`
- `EntryFormats = { printed: { href }; handwritten?: { href; status: "published" } }`, `LibraryEntryWithFormats = LibraryEntry & { formats?: EntryFormats }`.
- `formatsOf(entryId): EntryFormats | null` (sync, from dual.json; null when the id prefix is not a dual source type; it does not check membership of the 505).
- `DualPrinted` (the printed side of Study both; G's `loadPrinted` in `lib/dual/printedSource.ts` returns it).

Pages and components
- `pages/HandwrittenPages.tsx`: `HandwrittenPage` (/handwritten/:type/:ref) and `HandwrittenBothPage` (/both). One lazy chunk; routes in `routes.tsx` load `lib/dual/registry` with `import()`.
- `components/dual/sheet/HandwrittenSheet.tsx`: the sheet. Reuses the concept sheet CSS (`SHEET_CSS`: Theme Studio fonts, dark slate sheet, light paper pin, print as paper), `KlibBlockView` and `ExampleView`; adds the source banner, margin gutter rows, layouts, revision card. Extra CSS `hw.css` arrives `?inline` in the same `<style dangerouslySetInnerHTML>`.
- `components/dual/sheet/slots.tsx`: eager `import.meta.glob` slots for G's `FormatSwitcher` (`components/dual/switcher/FormatSwitcher.tsx`) and `StudyBoth` (`components/dual/both/StudyBoth.tsx`); a missing file renders a fallback. No React.lazy/Suspense on these prerendered pages.
- Download: "Download handwritten PDF" builds `hwToVisualNote(...)` and calls the existing `lib/vnotes/pdf` `downloadNote` (pdfmake worker), loaded on click.
- PageData (site/types.ts): `dualNote`, `dualSource` ({ sourceId, title, href, subject, kind }), `dualPrinted`.

## Index
- `scripts/klibIndexBuild.ts` loads every handwritten note, writes `dual.json`, and passes `publishedHandwritten` to `buildEntries`, which adds `formats` to those entries in the subject files. `LibraryEntry` (lead-owned) is unchanged. The packed search file does not carry `formats`: search shows one result per entry and badges call `formatsOf`.
- Search budget: 67 analytics Daily lessons joined the index (lead decision: KlibSubject `analytics`), measured 75.9 kB gzip against the 75 kB test budget. Daily summaries in search are now clipped to 60 characters like problem notes (their topics are already keywords), 73.1 kB.

## Sitemap and SEO
- Sitemap entries come from `build-site.mjs` (every prerendered, indexable path). Published handwritten pages and their `/both` pages are prerendered, so they are listed; preview pages are `noindex` and never in a default build.
- Each page: `<Seo>` title `"<title>: handwritten notes"` / `"<title>: printed and handwritten"`, summary as description, BreadcrumbList JSON-LD Home › Knowledge Library › subject › printed page › Handwritten notes.

## Shared-file edits (lead approved or one-line, additive)
- `lib/vnotes/types.ts`: NoteKind `"handwritten"`, `parseNoteId` regex, `noteHref` → `/handwritten/<type>/<ref>`.
- `lib/vnotes/pdf/doc.ts` line 443: `KIND_LABEL.handwritten = "HANDWRITTEN NOTES · KNOWLEDGE LIBRARY"` (approved).
- `lib/vnotes/registry.ts`: `ListedKind` also excludes `"handwritten"` (not listed in /visual-notes).
- `pages/VisualNotesPages.tsx`: `KIND_LABEL.handwritten` (Record<NoteKind> needs the key).
- `lib/klib/subjects.ts`: `SUBJECT_META` gains `analytics`; `DAILY_PHASE_SUBJECT` maps statistics-foundations, excel, analyst-statistics, eda, visualisation, power-bi, storytelling, business-analytics, analyst-interview → `analytics` (analyst-capstone and engineer-interview stay null). `src/test/klibRegistry.test.ts` pinned table updated.
- `lib/klib/adapters/index.ts`: `publishedHandwritten`, `formats`, the daily search clip.

## Process notes
- `dual.json` changes whenever a converter adds a note or QA changes a status, so `check:klib-index` (and the drift tests in klibRegistry.test.ts and dualEngine.test.ts) go red until someone runs `npm run klib:index`. Converters do not need to; the lead runs it before the final gates.

## Verification (2026-12-11)
- `npx tsc -b`: clean. ESLint on B's files: clean.
- `vitest run src/test/dualEngine.test.ts src/test/handwrittenNotes.test.ts src/test/klib*.test.ts src/test/vnotes*.test.ts`: 1325 passed, 5 skipped; the only failures seen were dual.json drift while converters were adding notes (green again after `npm run klib:index`).
- Preview build `DF_DIST=dist-site-b VITE_DF_DUAL_PREVIEW=1 node scripts/build-site.mjs`: 1707 pages (1596 in sitemap; preview pages are noindex, 0 /handwritten URLs in the sitemap). check-prerender: clean. Entry JS 264,328 B gzip (≤ 268,000), entry CSS 43,378 B gzip (≤ 45,000). No handwritten code in the entry chunk; one chunk per note.
- Browser (Chrome, reduced motion): /handwritten/guide/cte and /both in light and dark at 390 and 1280 px: 200, 0 console errors, no horizontal overflow, 9 sections, diagrams drawn, banner shown, G's switcher mounted. /knowledge-library/analytics renders (light/dark, 390/1280, 0 errors).

## Open issues
- A full default (non-preview) build was not run; the default path list is proven by the test (`allPaths()` without the flag has no /handwritten page for a draft/review note).
- Theory-note subject in `hwToVisualNote` without `opts.subject` falls back to SQL unless the slug is in NOTE_SLUG_SUBJECT; the page passes the subject from refs.json, G's export loader should too.
- `LEARN_SUBJECT_TO_KLIB.analytics` is still null (only Daily phases were remapped).
