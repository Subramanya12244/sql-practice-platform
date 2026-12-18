/**
 * Dual-format library: reads the PRINTED sources (Node only; used by tests and scripts, never shipped).
 * One function per question a converter or QA check needs: which sources are in scope, what their headings and fenced
 * code blocks are, and the content hash that pins a handwritten note to the source version it was checked against.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { HwSourceType } from "../site/lib/dual/types";

export const CONTENT = resolve(__dirname, "../site/content");

export interface PrintedSource {
  sourceId: string; // `note:cte`
  type: HwSourceType;
  ref: string;
  file: string; // absolute path
  format: "md" | "mindmap" | "shortcut-json";
  title: string;
  /** Headings the handwritten note must cover (md: ## and ###; mindmap: first-level branches; shortcut json: operations). */
  headings: string[];
  /** Code that must be reproduced (md: fenced blocks; shortcut json: each item's syntax; mindmap: none). */
  code: string[];
  /** Every label a mind map contains (all must appear in the note). Empty for other formats. */
  labels: string[];
  words: number;
  hash: string;
}

export const sha12 = (buf: Buffer | string) => createHash("sha1").update(buf).digest("hex").slice(0, 12);
export const normCode = (s: string) => s.replace(/\s+/g, " ").trim();

function stripFrontmatter(md: string): { fm: Record<string, string>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(md);
  if (!m) return { fm: {}, body: md };
  const fm: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (kv) fm[kv[1]] = kv[2].replace(/^["']|["']$/g, "");
  }
  return { fm, body: md.slice(m[0].length) };
}

/** `##`/`###` headings and fenced code blocks, ignoring anything inside a fence. */
export function parseMarkdown(body: string): { headings: string[]; code: string[] } {
  const headings: string[] = [];
  const code: string[] = [];
  let fence: string | null = null;
  let buf: string[] = [];
  for (const line of body.split("\n")) {
    const f = /^\s*(```+|~~~+)/.exec(line);
    if (f) {
      if (fence === null) { fence = f[1]; buf = []; continue; }
      if (line.trim().startsWith(fence)) { code.push(buf.join("\n")); fence = null; continue; }
    }
    if (fence !== null) { buf.push(line); continue; }
    const h = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) headings.push(h[2].trim());
  }
  return { headings, code };
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

interface MapNode { label: string; children?: MapNode[] }

function readSource(type: HwSourceType, ref: string, file: string, format: PrintedSource["format"]): PrintedSource {
  const raw = readFileSync(file);
  const text = raw.toString("utf8");
  const base = { sourceId: `${type}:${ref}`, type, ref, file, format, hash: sha12(raw) };
  if (format === "mindmap") {
    const m = JSON.parse(text) as { title: string; root: MapNode };
    const labels: string[] = [];
    const walk = (n: MapNode) => { labels.push(n.label); (n.children ?? []).forEach(walk); };
    walk(m.root);
    return { ...base, title: m.title, headings: (m.root.children ?? []).map((c) => c.label), code: [], labels, words: words(text) };
  }
  if (format === "shortcut-json") {
    const c = JSON.parse(text) as { title: string; items: { operation: string; syntax: string }[] };
    return { ...base, title: `${c.title} shortcuts`, headings: c.items.map((i) => i.operation), code: c.items.map((i) => i.syntax), labels: [], words: words(text) };
  }
  const { fm, body } = stripFrontmatter(text);
  const { headings, code } = parseMarkdown(body);
  const firstH1 = /^#\s+(.+)$/m.exec(body)?.[1];
  return { ...base, title: fm.title ?? firstH1 ?? ref, headings, code, labels: [], words: words(body) };
}

const mdFiles = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort() : []);

/** Daily days the library lists as lessons (same rule as lib/klib/adapters/daily.ts). */
function dailyLessonIds(): string[] {
  const cur = JSON.parse(readFileSync(join(CONTENT, "daily/curriculum.json"), "utf8")) as { days: { id: string; kind: string; path: string }[] };
  return cur.days
    .filter((d) => (d.kind === "lesson" || (d.kind === "checkpoint" && d.path === "common")) && existsSync(join(CONTENT, "daily/days", `${d.id}.md`)))
    .map((d) => d.id);
}

let cache: PrintedSource[] | null = null;

/** Every printed resource in scope for a handwritten counterpart, in a stable order. */
export function listPrintedSources(): PrintedSource[] {
  if (cache) return cache;
  const out: PrintedSource[] = [];
  for (const cat of readdirSync(join(CONTENT, "notes")).sort()) {
    for (const f of mdFiles(join(CONTENT, "notes", cat))) out.push(readSource("note", basename(f, ".md"), join(CONTENT, "notes", cat, f), "md"));
  }
  for (const f of mdFiles(join(CONTENT, "concepts"))) out.push(readSource("guide", basename(f, ".md"), join(CONTENT, "concepts", f), "md"));
  for (const f of mdFiles(join(CONTENT, "lessons"))) {
    // Lesson ids follow the site's slug (frontmatter `slug`), e.g. 09-ctes.md -> lesson:ctes.
    const { fm } = stripFrontmatter(readFileSync(join(CONTENT, "lessons", f), "utf8"));
    out.push(readSource("lesson", fm.slug ?? basename(f, ".md"), join(CONTENT, "lessons", f), "md"));
  }
  for (const f of mdFiles(join(CONTENT, "patterns"))) out.push(readSource("pattern", basename(f, ".md"), join(CONTENT, "patterns", f), "md"));
  for (const id of dailyLessonIds()) out.push(readSource("day", id, join(CONTENT, "daily/days", `${id}.md`), "md"));
  for (const f of readdirSync(join(CONTENT, "mindmaps")).filter((x) => x.endsWith(".json")).sort()) {
    out.push(readSource("map", basename(f, ".json"), join(CONTENT, "mindmaps", f), "mindmap"));
  }
  for (const f of readdirSync(join(CONTENT, "shortcuts")).sort()) {
    const p = join(CONTENT, "shortcuts", f);
    if (f.endsWith(".json")) out.push(readSource("shortcut", basename(f, ".json"), p, "shortcut-json"));
    else if (f.endsWith(".md")) out.push(readSource("shortcut", basename(f, ".md"), p, "md"));
  }
  out.push(readSource("cheatsheet", "main", join(CONTENT, "cheatsheet.md"), "md"));
  cache = out;
  return out;
}

export function printedSource(sourceId: string): PrintedSource | undefined {
  return listPrintedSources().find((s) => s.sourceId === sourceId);
}
