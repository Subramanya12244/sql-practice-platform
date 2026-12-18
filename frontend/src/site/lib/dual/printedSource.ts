/**
 * Dual-format library (Agent G): the PRINTED side of a source, read through the site's existing content loaders.
 *
 * Used by Study both (B's /handwritten/:type/:ref/both route load() puts the result in `data.dualPrinted`) and by the export
 * (printed PDFs). Nothing is copied: every text comes from the loader the printed page itself uses (lib/learning, lib/content,
 * lib/daily). Loaders are imported with `await import()`, so this module stays out of every chunk that does not export or
 * study both.
 *
 * Markdown shape per type (what the printed page shows, in its order):
 *   note / guide / pattern / cheatsheet / shortcut page: the page body as is.
 *   lesson: its markdown segments; each ```exercise block becomes a short "Exercise n" quote with the prompt (the page runs
 *           exercises interactively and keeps the solution behind a reveal, so the solution is not printed).
 *   day: the lesson's `##` sections in file order (the day page renders the same sections).
 *   map: the MindMap JSON. shortcut category: the ShortcutCategory JSON.
 */
import type { DualPrinted } from "./formats";
import { parseSourceId, printedHref } from "./hrefs";

/** The printed source of `sourceId`, or null when it does not exist. Never throws for an unknown id. */
export async function loadPrinted(sourceId: string): Promise<DualPrinted | null> {
  const p = parseSourceId(sourceId);
  if (!p) return null;
  const href = printedHref(sourceId);
  if (!href) return null;
  const base = { sourceId, href };
  switch (p.type) {
    case "note": {
      const n = await (await import("../learning")).loadNote(p.ref);
      return n ? { ...base, format: "md", title: n.title, md: n.body } : null;
    }
    case "guide": {
      const g = await (await import("../content")).loadGuide(p.ref);
      return g ? { ...base, format: "md", title: g.title, md: g.body } : null;
    }
    case "cheatsheet": {
      const g = p.ref === "main" ? await (await import("../content")).loadCheatsheet() : undefined;
      return g ? { ...base, format: "md", title: g.title || "SQL cheat sheet", md: g.body } : null;
    }
    case "pattern": {
      const x = await (await import("../learning")).loadPattern(p.ref);
      return x ? { ...base, format: "md", title: x.title, md: x.body } : null;
    }
    case "lesson": {
      const l = await (await import("../content")).loadLesson(p.ref);
      if (!l) return null;
      const md = l.segments.map((s) => (s.kind === "md" ? s.text.trim()
        : `> **Exercise ${s.exercise.index + 1}.** ${s.exercise.prompt.replace(/\n+/g, " ")}\n>\n> *Run it and reveal the solution on the lesson page.*`)).join("\n\n");
      return { ...base, format: "md", title: l.title, md };
    }
    case "day": {
      const daily = await import("../daily");
      const meta = daily.DAY_BY_ID.get(p.ref);
      const content = meta ? await daily.loadDay(p.ref) : null;
      if (!meta || !content) return null;
      const md = Object.entries(content.sections).map(([h, body]) => `## ${h}\n\n${body}`).join("\n\n");
      return { ...base, format: "md", title: meta.title, md };
    }
    case "map": {
      const m = await (await import("../learning")).loadMap(p.ref);
      return m ? { ...base, format: "mindmap", title: m.title, map: m } : null;
    }
    case "shortcut": {
      const lib = await import("../learning");
      const cat = (await lib.loadShortcuts()).find((c) => c.category === p.ref);
      if (cat) return { ...base, format: "shortcut-json", title: `${cat.title} shortcuts`, shortcut: cat };
      const page = await lib.loadShortcutPage(p.ref);
      return page ? { ...base, format: "md", title: page.title, md: page.body } : null;
    }
    default:
      return null;
  }
}
