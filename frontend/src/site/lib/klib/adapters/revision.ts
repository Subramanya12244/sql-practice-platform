/**
 * Revision material: the 13 shortcut categories (/shortcuts#sc-<category>), the two shortcut pages
 * (/shortcuts/<slug>) and the SQL cheat sheet (/cheatsheet). Ids: `shortcut:<category|slug>`, `cheatsheet:main`.
 */
import type { MarkdownPage, ShortcutCategory } from "../../learning";
import type { LibraryEntry } from "../types";
import { clip, entry, src } from "./common";

export function adaptShortcuts(categories: readonly ShortcutCategory[], pages: readonly Omit<MarkdownPage, "body">[]): LibraryEntry[] {
  const cats = [...categories].sort((a, b) => a.order - b.order).map((c) => entry({
    id: `shortcut:${c.category}`,
    kind: "revision",
    title: `${c.title} shortcuts`,
    subject: "sql",
    category: "Shortcuts",
    summary: clip(`${c.items.length} quick-reference commands: ${c.items.map((i) => i.operation).join(", ")}.`, 200),
    keywords: c.items.map((i) => i.operation).slice(0, 20),
    tags: ["shortcuts", "revision"],
    source: src("shortcut", c.category, `/shortcuts#sc-${c.category}`),
  }));
  const docs = pages.map((p) => entry({
    id: `shortcut:${p.slug}`,
    kind: "revision",
    title: p.title,
    subject: "sql",
    category: "Shortcuts",
    summary: clip(p.description),
    tags: ["revision"],
    source: src("shortcut", p.slug, `/shortcuts/${p.slug}`),
  }));
  return [...cats, ...docs];
}

export function adaptCheatsheet(sheet: { title: string; description: string } | undefined): LibraryEntry[] {
  if (!sheet) return [];
  return [entry({
    id: "cheatsheet:main",
    kind: "revision",
    title: sheet.title,
    subject: "sql",
    category: "Cheat sheets",
    summary: clip(sheet.description),
    keywords: ["cheat sheet", "sql syntax"],
    tags: ["revision", "cheat sheet"],
    source: src("cheatsheet", "main", "/cheatsheet"),
  })];
}
