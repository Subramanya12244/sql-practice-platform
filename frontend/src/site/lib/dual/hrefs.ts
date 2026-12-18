/**
 * Dual-format library hrefs (Agent B). Pure and synchronous: maps a printed source id (`guide:cte`, `day:d001`,
 * `shortcut:joins`...) to its three pages. The printed rules are the Knowledge Library adapters' rules
 * (lib/klib/adapters/*), so a `formats.printed.href` always equals the entry's `source.href`:
 *
 *   note:<slug>         /notes/<slug>
 *   guide:<slug>        /concepts/<slug>
 *   lesson:<slug>       /learn/<slug>              (slug = the lesson's frontmatter slug)
 *   pattern:<slug>      /patterns/<slug>
 *   day:<id>            /daily/day/<n> or /daily/<path>/day/<n>   (adapters/daily.ts hrefOf, via the curriculum)
 *   map:<slug>          /mindmaps/<slug>
 *   shortcut:<cat>      /shortcuts#sc-<cat>        (a category JSON)
 *   shortcut:<page>     /shortcuts/<page>          (the two markdown pages)
 *   cheatsheet:main     /cheatsheet
 *
 * Handwritten: /handwritten/<type>/<ref>; Study both: /handwritten/<type>/<ref>/both.
 * lib/daily is already in the entry chunk (routes.tsx), so importing it here adds nothing to any page.
 */
import { DAY_BY_ID, dayHref } from "../daily";
import { HW_SOURCE_TYPES, type HwSourceType } from "./types";

/** The shortcut markdown pages (/shortcuts/<slug>); every other `shortcut:` ref is a category (/shortcuts#sc-<cat>). Same list as scripts/klibIndexBuild.ts SHORTCUT_PAGES. */
export const SHORTCUT_PAGES: ReadonlySet<string> = new Set(["comparisons", "interview-revision"]);

const REF = /^[a-z0-9][a-z0-9_-]*$/i;

export const sourceIdOf = (type: HwSourceType, ref: string) => `${type}:${ref}`;

/** `guide:cte` → { type: "guide", ref: "cte" }; null for anything that is not a dual source id shape. */
export function parseSourceId(id: string): { type: HwSourceType; ref: string } | null {
  const i = id.indexOf(":");
  if (i < 1) return null;
  const type = id.slice(0, i) as HwSourceType;
  const ref = id.slice(i + 1);
  if (!HW_SOURCE_TYPES.includes(type) || !REF.test(ref)) return null;
  if (type === "cheatsheet" && ref !== "main") return null;
  return { type, ref };
}

/** The existing printed page of a source, or null when the id is not a dual source (or a Daily day that does not exist). */
export function printedHref(sourceId: string): string | null {
  const p = parseSourceId(sourceId);
  if (!p) return null;
  switch (p.type) {
    case "note": return `/notes/${p.ref}`;
    case "guide": return `/concepts/${p.ref}`;
    case "lesson": return `/learn/${p.ref}`;
    case "pattern": return `/patterns/${p.ref}`;
    case "map": return `/mindmaps/${p.ref}`;
    case "cheatsheet": return "/cheatsheet";
    case "shortcut": return SHORTCUT_PAGES.has(p.ref) ? `/shortcuts/${p.ref}` : `/shortcuts#sc-${p.ref}`;
    case "day": {
      const d = DAY_BY_ID.get(p.ref);
      return d ? dayHref(d) : null;
    }
  }
}

/** /handwritten/<type>/<ref> (exists only when the note is published, or in a preview build). */
export function handwrittenHref(sourceId: string): string {
  const p = parseSourceId(sourceId);
  if (!p) throw new Error(`Not a dual-format source id: ${sourceId}`);
  return `/handwritten/${p.type}/${p.ref}`;
}

/** /handwritten/<type>/<ref>/both (Study both: printed and handwritten side by side). */
export const bothHref = (sourceId: string): string => `${handwrittenHref(sourceId)}/both`;
