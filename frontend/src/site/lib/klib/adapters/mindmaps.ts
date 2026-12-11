/** Mind maps (content/mindmaps/<slug>.json) → `map:<slug>` at /mindmaps/<slug>. Keywords are the first-level node labels. */
import type { MindMap } from "../../learning";
import type { LibraryEntry } from "../types";
import { subjectOfMap } from "../subjects";
import { clip, entry, src } from "./common";

export function adaptMindMaps(maps: readonly MindMap[]): LibraryEntry[] {
  return maps.map((m) => {
    const notes = new Set<string>();
    const walk = (n: MindMap["root"]) => { if (n.note) notes.add(n.note); (n.children ?? []).forEach(walk); };
    walk(m.root);
    return entry({
      id: `map:${m.slug}`,
      kind: "mindmap",
      title: m.title,
      subject: subjectOfMap(m.slug),
      category: "Mind maps",
      summary: clip(m.description),
      keywords: (m.root.children ?? []).slice(0, 12).map((c) => c.label),
      tags: ["mind map"],
      // The first few notes the map links to, so "related" reads as "the map of this area".
      related: [...notes].slice(0, 8).map((s) => `note:${s}`),
      source: src("mindmap", m.slug, `/mindmaps/${m.slug}`),
    });
  });
}
