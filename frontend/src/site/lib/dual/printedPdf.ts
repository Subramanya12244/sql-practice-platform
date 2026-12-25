/**
 * Dual-format library (Agent G): printed PDFs and merged printed + handwritten PDFs. PURE: no DOM, no fetch, so it runs in the
 * existing Visual Notes PDF worker (lib/vnotes/pdf/pdf.worker.ts, `dual` request) and directly in Node tests.
 *
 *   buildPrintedDoc(inputs, o)  printed sources (markdown, mind map JSON, shortcut JSON) → pdfmake document
 *   buildDualDoc(parts, o)      any sequence of printed parts and handwritten VisualNotes → ONE pdfmake document
 *
 * Layout (same geometry, fonts and pagination rules as the Visual Notes PDFs, lib/vnotes/pdf/doc.ts):
 * - A4 portrait, running header (document title; current topic and format) and footer "Page X of Y".
 * - More than one part: a cover (kicker, title, subtitle, course names, counts, the unavailable items notice) and a contents
 *   page (pdfmake toc). Each course starts with a course heading; each topic-format part starts on a new page with its format
 *   band ("PRINTED THEORY" / "HANDWRITTEN NOTES"), course and module, and the page it comes from.
 * - Printed parts: real text in VN Text, headings in bold sans (never the hand font), code in VN Mono with syntax colour,
 *   wrapped with ↪ continuations and split into page-sized chunks; markdown tables as native tables; lists, quotes, rules.
 *   Mermaid diagrams cannot be drawn without a browser: their source is printed, labelled, with the page link.
 * - Handwritten parts: the note's own content from buildDocDefinition (hand font, sketch diagrams, provenance labels);
 *   their pages get the notebook rules (faint lines and margin) so the two formats are visibly different.
 * - A heading is never the last thing on a page (keepRules from doc.ts, ids `vnh:<n>:<height>`).
 */
import type { Content, ContextPageSize, TDocumentDefinitions } from "pdfmake/interfaces";
import type { TokenKind } from "../notes/highlight";
import { buildDocDefinition, codeCols, CONTENT_W, inline, keepRules, PAGE, wrapCodeLines, type DiagramRenderer, type SpecRenderer } from "../vnotes/pdf/doc";
import { MONO, TEXT } from "../vnotes/pdf/fonts";
import { INK, PAPER } from "../vnotes/ink";
import type { VisualNote } from "../vnotes/types";
import type { MapNode, MindMap, ShortcutCategory } from "../learning";

/** What a printed part needs: the shape of B's `DualPrinted` (lib/dual/formats.ts), plus course and module for headings. */
export interface PrintedPdfInput {
  sourceId: string;
  format: "md" | "mindmap" | "shortcut-json";
  title: string;
  href: string;
  md?: string;
  map?: MindMap;
  shortcut?: ShortcutCategory;
  course?: string;
  module?: string;
}

export type DualDocPart =
  | { kind: "printed"; source: PrintedPdfInput }
  | { kind: "handwritten"; note: VisualNote; title: string; href?: string; course?: string; module?: string };

export interface DualDocOptions {
  /** Document title (cover, running header, PDF metadata). */
  title: string;
  subtitle?: string;
  /** YYYY-MM-DD shown on the cover (default today). */
  generatedAt?: string;
  /** Absolute site origin: relative links in the text and the "From" lines become clickable. */
  siteUrl?: string;
  /** Shown on the cover (e.g. which selected items are unavailable in a format). */
  notice?: string;
  /** Force the cover + contents even for a single part (merged exports always have one). */
  cover?: boolean;
}

export interface DualDocReport { parts: number; printed: number; handwritten: number; headings: string[]; mermaid: number; tables: number; codeBlocks: number }

const C = { ink: INK.graphite.ink, muted: "#55555b", faint: "#76767c", rule: "#d9d9d3", codeBg: "#f6f6f2", codeBorder: "#d6d6cf" } as const;
const FORMAT_LABEL = { printed: "Printed theory", handwritten: "Handwritten notes" } as const;
const CODE_SIZE = 8;
const CODE_CHUNK = 56; // lines per unbreakable code chunk (a little under one page body)
const CODE_COLORS: Record<TokenKind, string> = { kw: INK.definition.ink, fn: INK.result.ink, str: INK.warning.ink, num: INK.advanced.ink, com: "#6b6b70", op: C.muted, plain: C.ink };
const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

export interface Ctx { o: DualDocOptions; uid: { n: number }; report: DualDocReport; marks: { node: object; title: string; format: "printed" | "handwritten" }[] }
const newReport = (parts = 0): DualDocReport => ({ parts, printed: 0, handwritten: 0, headings: [], mermaid: 0, tables: 0, codeBlocks: 0 });
/** A fresh build context (tests call markdownContent / printedBody with it). */
export const newCtx = (o: DualDocOptions): Ctx => ({ o, uid: { n: 0 }, report: newReport(), marks: [] });

// ── Inline and blocks ────────────────────────────────────────────────────
const run = (md: string, c: Ctx) => inline(stripHtml(md), { siteUrl: c.o.siteUrl });

/** Inline HTML the markdown uses (<details>/<summary>, <br>, <kbd>...) as plain text; never dropped silently. */
export function stripHtml(s: string): string {
  return s
    .replace(/<summary>([\s\S]*?)<\/summary>/gi, "$1 — Answer: ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/?(details|summary|kbd|span|div|p|b|i|em|strong|code|sup|sub|small|mark|u)[^>]*>/gi, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function heading(text: string, level: number, c: Ctx): Content {
  const size = level <= 1 ? 17 : level === 2 ? 13.5 : level === 3 ? 11.5 : 10.5;
  const h = Math.round(size * 1.6 + 14);
  c.report.headings.push(text);
  return {
    text: run(text, c), bold: true, fontSize: size, color: C.ink, margin: [0, level <= 2 ? 12 : 8, 0, 4],
    headlineLevel: 1, id: `vnh:${++c.uid.n}:${h}`,
  } as Content;
}

const CODE_LANG: Record<string, "sql" | "python"> = { sql: "sql", "sql-syntax": "sql", postgresql: "sql", postgres: "sql", python: "python", "python-syntax": "python", py: "python", pandas: "python" };
const LANG_LABEL: Record<string, string> = { output: "Output", text: "Text", "sql-syntax": "SQL syntax", "python-syntax": "Python syntax", stdin: "Input" };

function codeBlock(src: string, info: string, c: Ctx, caption?: string): Content[] {
  c.report.codeBlocks++;
  const [langRaw, mode] = info.trim().split(/\s+/);
  const lang = (langRaw ?? "").toLowerCase();
  const hl = CODE_LANG[lang] ?? "text";
  const lines = wrapCodeLines(src, hl, codeCols(CONTENT_W));
  const label = caption ?? [LANG_LABEL[lang] ?? (lang ? lang.toUpperCase() : ""), mode === "run" || mode === "local" ? "(runnable on the page)" : ""].filter(Boolean).join(" ");
  const chunks: [number, number][] = [];
  for (let i = 0; i < Math.max(1, lines.length); i += CODE_CHUNK) chunks.push([i, Math.min(lines.length, i + CODE_CHUNK)]);
  const mark = (s: string) => ({ text: s, fontSize: 7, italics: true, color: C.faint, margin: [0, 1, 0, 1] });
  return chunks.map(([a, z], k) => {
    const rows = lines.slice(a, z).map((l) => [
      { text: l.no ? String(l.no) : "", color: C.faint, alignment: "right", fontSize: 7 },
      { text: l.runs.length ? l.runs.map((r) => ({ text: r.text, color: CODE_COLORS[r.kind], bold: r.kind === "kw" })) : [{ text: " " }], preserveLeadingSpaces: true, noWrap: true },
    ]);
    return {
      stack: [
        ...(k === 0 && label ? [{ text: label, fontSize: 7, bold: true, characterSpacing: 0.5, color: C.muted, margin: [0, 0, 0, 2] }] : []),
        ...(k > 0 ? [mark("code continued from the previous page")] : []),
        {
          table: { widths: [18, "*"], body: rows.length ? rows : [[{ text: "" }, { text: " " }]] },
          layout: {
            fillColor: () => C.codeBg, hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 || i === node.table.body.length ? 0.6 : 0),
            vLineWidth: (i: number) => (i === 0 || i === 2 ? 0.6 : 0), hLineColor: () => C.codeBorder, vLineColor: () => C.codeBorder,
            paddingTop: () => 0.6, paddingBottom: () => 0.6, paddingLeft: (i: number) => (i === 0 ? 3 : 6), paddingRight: (i: number) => (i === 0 ? 3 : 4),
          },
          font: MONO, fontSize: CODE_SIZE,
        },
        ...(k < chunks.length - 1 ? [mark("continues on the next page")] : []),
      ],
      unbreakable: true, margin: [0, 2, 0, 8],
    } as Content;
  });
}

function splitRow(line: string): string[] {
  const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cur = "", tick = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === "`") tick = !tick;
    if (ch === "\\" && t[i + 1] === "|") { cur += "|"; i++; continue; }
    if (ch === "|" && !tick) { cells.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function table(lines: string[], c: Ctx): Content {
  c.report.tables++;
  const head = splitRow(lines[0]);
  const body = lines.slice(2).map(splitRow);
  const n = Math.max(head.length, ...body.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: n }, (_, i) => r[i] ?? "");
  return {
    table: {
      headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: Array.from({ length: n }, () => "*"),
      body: [pad(head).map((h) => ({ text: run(h, c), bold: true, fillColor: INK.graphite.wash })), ...body.map((r) => pad(r).map((x) => ({ text: run(x, c) })))],
    },
    layout: { hLineColor: () => C.rule, vLineColor: () => C.rule, hLineWidth: () => 0.5, vLineWidth: () => 0.5, paddingTop: () => 2.5, paddingBottom: () => 2.5 },
    fontSize: 8.5, margin: [0, 2, 0, 8],
  } as Content;
}

interface ListItem { depth: number; ordered: boolean; text: string }
function list(items: ListItem[], c: Ctx): Content {
  // Nested list by indentation (depth = leading spaces / 2).
  const build = (from: number, depth: number): { node: Content; next: number } => {
    const out: unknown[] = [];
    const ordered = items[from].ordered;
    let i = from;
    while (i < items.length && items[i].depth >= depth) {
      if (items[i].depth > depth) {
        const sub = build(i, items[i].depth);
        out.push(sub.node);
        i = sub.next;
        continue;
      }
      out.push({ text: run(items[i].text, c), margin: [0, 0, 0, 2] });
      i++;
    }
    return { node: (ordered ? { ol: out } : { ul: out }) as Content, next: i };
  };
  const { node } = build(0, items[0].depth);
  return { stack: [node], margin: [0, 0, 0, 6] } as Content;
}

function quote(md: string, c: Ctx): Content {
  return {
    table: { widths: ["*"], body: [[{ stack: markdownContent(md, c, true) }]] },
    layout: { hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 2 : 0), vLineColor: () => C.rule, fillColor: () => "#f7f7f4", paddingLeft: () => 9, paddingRight: () => 8, paddingTop: () => 4, paddingBottom: () => 2 },
    margin: [0, 2, 0, 8],
  } as Content;
}

/**
 * Markdown (the subset the site's content uses: CONTENT_SPEC) → pdfmake nodes. Headings, paragraphs, nested lists, tables,
 * fenced code (any info string), block quotes, rules, images (as their alt text), inline HTML as text. Exported for tests.
 */
export function markdownContent(md: string, c: Ctx, nested = false): Content[] {
  const out: Content[] = [];
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    const text = para.join(" ").replace(/\s+/g, " ").trim();
    para = [];
    if (!text) return;
    const img = /^!\[([^\]]*)\]\([^)]*\)$/.exec(text);
    out.push({ text: img ? `[Figure: ${img[1] || "image"} — shown on the page]` : run(text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "[Figure: $1]"), c), italics: !!img || undefined, color: img ? C.muted : undefined, margin: [0, 0, 0, 6] } as Content);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^\s*(```+|~~~+)\s*(.*)$/.exec(line);
    if (fence) {
      flush();
      const buf: string[] = [];
      let j = i + 1;
      for (; j < lines.length && !lines[j].trim().startsWith(fence[1]); j++) buf.push(lines[j]);
      i = j;
      const info = fence[2].trim();
      if (/^mermaid\b/i.test(info)) {
        c.report.mermaid++;
        out.push(...codeBlock(buf.join("\n"), "text", c, "DIAGRAM (Mermaid source; the drawing is on the page)"));
      } else out.push(...codeBlock(buf.join("\n"), info, c));
      continue;
    }
    const h = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) { flush(); out.push(heading(h[2], h[1].length + (nested ? 2 : 0), c)); continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flush();
      const rows = [line];
      let j = i + 1;
      for (; j < lines.length && /^\s*\|/.test(lines[j]); j++) rows.push(lines[j]);
      i = j - 1;
      out.push(table(rows, c));
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const buf: string[] = [];
      let j = i;
      for (; j < lines.length && /^\s*>/.test(lines[j]); j++) buf.push(lines[j].replace(/^\s*>\s?/, ""));
      i = j - 1;
      out.push(quote(buf.join("\n"), c));
      continue;
    }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const items: ListItem[] = [];
      let j = i;
      for (; j < lines.length; j++) {
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[j]);
        if (m) { items.push({ depth: Math.floor(m[1].length / 2), ordered: /\d/.test(m[2]), text: m[3] }); continue; }
        // A continuation line (indented, not blank, not a new block) belongs to the previous item.
        if (/^\s{2,}\S/.test(lines[j]) && items.length && !/^\s*(```|~~~|\||>)/.test(lines[j])) { items[items.length - 1].text += ` ${lines[j].trim()}`; continue; }
        break;
      }
      i = j - 1;
      out.push(list(items, c));
      continue;
    }
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) {
      flush();
      out.push({ canvas: [{ type: "line", x1: 0, y1: 4, x2: CONTENT_W, y2: 4, lineWidth: 0.5, lineColor: C.rule }], margin: [0, 2, 0, 8] } as Content);
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    para.push(line.trim());
  }
  flush();
  return out;
}

// ── Mind maps and shortcut sheets ────────────────────────────────────────
function mapContent(m: MindMap, c: Ctx): Content[] {
  const label = (n: MapNode) => run(n.detail ? `**${n.label}** — ${n.detail}` : `**${n.label}**`, c);
  const tree = (nodes: MapNode[]): Content => ({ ul: nodes.map((n) => (n.children?.length ? { stack: [{ text: label(n), margin: [0, 0, 0, 1.5] }, tree(n.children)] } : { text: label(n), margin: [0, 0, 0, 1.5] })) } as Content);
  const out: Content[] = [];
  if (m.description) out.push({ text: run(m.description, c), color: C.muted, margin: [0, 0, 0, 6] } as Content);
  out.push({ text: run(`Outline of the mind map: **${m.root.label}** and every branch below it (the interactive map is on the page).`, c), fontSize: 8.5, italics: true, color: C.muted, margin: [0, 0, 0, 6] } as Content);
  for (const b of m.root.children ?? []) {
    out.push(heading(b.label, 2, c));
    if (b.detail) out.push({ text: run(b.detail, c), margin: [0, 0, 0, 4] } as Content);
    if (b.children?.length) out.push({ stack: [tree(b.children)], margin: [0, 0, 0, 6] } as Content);
  }
  return out;
}

function shortcutContent(s: ShortcutCategory, c: Ctx): Content[] {
  const out: Content[] = [];
  for (const it of s.items) {
    out.push(heading(it.operation, 3, c));
    out.push(...codeBlock(it.syntax, "sql", c, "SYNTAX"));
    if (it.explanation) out.push({ text: run(it.explanation, c), margin: [0, 0, 0, 4] } as Content);
    if (it.example) out.push(...codeBlock(it.example, "sql", c, "EXAMPLE"));
    if (it.expected) out.push({ text: [{ text: "Result: ", bold: true }, ...run(it.expected, c)], fontSize: 8.5, color: C.muted, margin: [0, 0, 0, 4] } as Content);
    if (it.notes.length) out.push({ text: run(`See: ${it.notes.map((n) => `[${n}](/notes/${n})`).join(", ")}`, c), fontSize: 8.5, margin: [0, 0, 0, 6] } as Content);
  }
  return out;
}

/** Body of one printed source (no title band). Exported for tests. */
export function printedBody(s: PrintedPdfInput, c: Ctx): Content[] {
  if (s.format === "mindmap" && s.map) return mapContent(s.map, c);
  if (s.format === "shortcut-json" && s.shortcut) return shortcutContent(s.shortcut, c);
  // The page title is printed in the band: drop a leading "# Title" that only repeats it.
  const md = (s.md ?? "").replace(/^\s*#\s+(.+)\n/, (all, t: string) => (t.trim().toLowerCase() === s.title.trim().toLowerCase() ? "" : all));
  return markdownContent(md, c);
}

// ── Document ─────────────────────────────────────────────────────────────
const fromLine = (href: string | undefined, c: Ctx): Content[] => {
  if (!href) return [];
  const url = c.o.siteUrl && href.startsWith("/") ? c.o.siteUrl + href : href;
  return [{ text: [{ text: "From ", color: C.faint }, { text: url, link: /^https?:/.test(url) ? url : undefined, color: INK.definition.ink, decoration: /^https?:/.test(url) ? "underline" : undefined }], fontSize: 8 } as Content];
};

function band(kind: "printed" | "handwritten", title: string, course: string | undefined, module: string | undefined, href: string | undefined, c: Ctx, toc: boolean, breakBefore: boolean): Content[] {
  const titleNode = {
    text: kind === "printed" ? title : `${title} · handwritten notes`,
    bold: true, fontSize: kind === "printed" ? 20 : 10, color: kind === "printed" ? C.ink : C.muted, lineHeight: 1.1,
    ...(toc ? { tocItem: true, tocStyle: { font: TEXT, fontSize: 10, bold: false }, tocMargin: [12, 2, 0, 0], tocNumberStyle: { fontSize: 9, color: C.muted } } : {}),
  };
  c.marks.push({ node: titleNode, title, format: kind });
  return [{
    stack: [
      { text: [kind === "printed" ? "PRINTED THEORY" : "HANDWRITTEN NOTES", course ? ` · ${course.toUpperCase()}` : "", module ? ` · ${module}` : ""].join(""), fontSize: 7.5, bold: true, characterSpacing: 1.2, color: kind === "printed" ? C.muted : INK.definition.ink },
      titleNode,
      ...fromLine(href, c),
      { canvas: [{ type: "line", x1: 0, y1: 3, x2: CONTENT_W, y2: 3, lineWidth: kind === "printed" ? 1.2 : 0.6, lineColor: kind === "printed" ? C.ink : INK.definition.ink, ...(kind === "handwritten" ? { dash: { length: 3, space: 2 } } : {}) }], margin: [0, 2, 0, 8] },
    ],
    unbreakable: true, margin: [0, 0, 0, 4], ...(breakBefore ? { pageBreak: "before" } : {}),
  } as Content];
}

/**
 * One document from printed parts and handwritten notes, in the given order. More than one part (or `cover`): cover +
 * contents; course headings whenever the course changes (when parts name more than one course).
 */
export function buildDualDoc(parts: DualDocPart[], o: DualDocOptions, deps: { renderDiagram?: DiagramRenderer; renderSpec?: SpecRenderer } = {}): { def: TDocumentDefinitions; report: DualDocReport } {
  if (!parts.length) throw new Error("Nothing to put in the PDF.");
  const c = newCtx(o);
  const report = c.report;
  report.parts = parts.length;
  const collection = parts.length > 1 || !!o.cover;
  const generated = o.generatedAt ?? new Date().toISOString().slice(0, 10);
  const courseOf = (p: DualDocPart) => (p.kind === "printed" ? p.source.course : p.course);
  const courses = [...new Set(parts.map(courseOf).filter((x): x is string => !!x))];
  const content: Content[] = [];
  if (collection) {
    const np = parts.filter((p) => p.kind === "printed").length;
    const nh = parts.length - np;
    const topics = new Set(parts.map((p) => (p.kind === "printed" ? p.source.sourceId : p.note.id.replace(/^handwritten:/, "")))).size;
    content.push(
      { text: "DATAFORGE · KNOWLEDGE LIBRARY", fontSize: 8.5, bold: true, characterSpacing: 1.5, color: C.muted, margin: [0, 40, 0, 10] },
      { text: o.title, bold: true, fontSize: 28, lineHeight: 1.05, color: C.ink },
      { canvas: [{ type: "line", x1: 0, y1: 4, x2: Math.min(CONTENT_W, 200), y2: 4, lineWidth: 2, lineColor: C.ink }], margin: [0, 4, 0, 10] },
      { text: `${o.subtitle ? `${o.subtitle} · ` : ""}generated ${generated}`, fontSize: 11, color: C.muted },
      ...(courses.length ? [{ text: [{ text: courses.length === 1 ? "Course: " : "Courses: ", bold: true }, courses.join(", ")], fontSize: 10.5, margin: [0, 8, 0, 0] } as Content] : []),
      { text: [`${topics} topic${topics === 1 ? "" : "s"}`, np ? ` · ${np} printed` : "", nh ? ` · ${nh} handwritten` : ""].join(""), fontSize: 10.5, color: C.muted, margin: [0, 2, 0, 0] },
      ...(o.notice ? [{ text: o.notice, fontSize: 9, color: INK.warning.ink, margin: [0, 10, 0, 0] } as Content] : []),
      { toc: { title: { text: "Contents", bold: true, fontSize: 16, color: C.ink, margin: [0, 26, 0, 8] }, numberStyle: { color: C.muted } } } as Content,
    );
  }
  let lastCourse: string | undefined;
  let first = true;
  for (const p of parts) {
    const course = courseOf(p);
    let breakBefore = collection || !first;
    if (collection && courses.length > 1 && course && course !== lastCourse) {
      content.push({ text: `Course: ${course}`, bold: true, fontSize: 22, color: C.ink, pageBreak: "before", margin: [0, 0, 0, 10], tocItem: true, tocStyle: { font: TEXT, bold: true, fontSize: 11 }, tocMargin: [0, 8, 0, 2] } as Content);
      breakBefore = false;
    }
    lastCourse = course;
    first = false;
    if (p.kind === "printed") {
      report.printed++;
      content.push(...band("printed", p.source.title, p.source.course, p.source.module, p.source.href, c, collection, breakBefore));
      content.push(...printedBody(p.source, c));
    } else {
      report.handwritten++;
      content.push(...band("handwritten", p.title, p.course, p.module, p.href, c, collection, breakBefore));
      // The note's own content (title block, sections, sketch diagrams), laid out by the Visual Notes builder.
      const { def } = buildDocDefinition([p.note], { title: p.note.title, includeSpoilers: true, generatedAt: generated, siteUrl: o.siteUrl, uid: c.uid }, deps);
      content.push(...(def.content as Content[]));
    }
  }

  const marks = c.marks;
  const at = (page: number) => {
    let cur: (typeof marks)[number] | undefined;
    for (const m of marks) {
      const pg = (m.node as { positions?: { pageNumber: number }[] }).positions?.[0]?.pageNumber;
      if (pg !== undefined && pg <= page) cur = m;
    }
    return cur;
  };
  const def: TDocumentDefinitions = {
    pageSize: "A4", pageOrientation: "portrait", pageMargins: [PAGE.MX, PAGE.TOP, PAGE.MX, PAGE.BOTTOM],
    defaultStyle: { font: TEXT, fontSize: 9.5, lineHeight: 1.3, color: C.ink },
    info: { title: o.title, author: "DataForge", subject: "DataForge Knowledge Library", creator: "DataForge Knowledge Library", producer: "DataForge Knowledge Library (pdfmake)" },
    // Notebook rules on handwritten pages only.
    background: (page: number, size: ContextPageSize) => {
      if (at(page)?.format !== "handwritten") return null as unknown as Content;
      const lines: Record<string, unknown>[] = [];
      for (let y = PAGE.TOP + 18; y < size.height - PAGE.BOTTOM; y += 18) lines.push({ type: "line", x1: PAGE.MX - 6, y1: y, x2: size.width - PAGE.MX + 6, y2: y, lineWidth: 0.35, lineColor: PAPER.rule });
      lines.push({ type: "line", x1: PAGE.MX - 14, y1: 0, x2: PAGE.MX - 14, y2: size.height, lineWidth: 0.5, lineColor: PAPER.margin });
      return { canvas: lines } as unknown as Content;
    },
    header: (page: number) => {
      if (collection && page === 1) return null;
      const m = at(page);
      return {
        columns: [{ text: `DataForge Knowledge Library · ${truncate(o.title, 46)}`, width: "*" }, { text: m ? `${truncate(m.title, 40)} — ${FORMAT_LABEL[m.format]}` : "", alignment: "right", width: "*" }],
        columnGap: 12, fontSize: 7.5, color: C.faint, margin: [PAGE.MX, 30, PAGE.MX, 0],
      } as Content;
    },
    footer: (page: number, pages: number) => ({
      columns: [{ text: "dataforge · knowledge library", width: "*" }, { text: `Page ${page} of ${pages}`, alignment: "right", width: "auto" }],
      fontSize: 7.5, color: C.faint, margin: [PAGE.MX, 22, PAGE.MX, 0],
    } as Content),
    pageBreakBefore: keepRules as TDocumentDefinitions["pageBreakBefore"],
    content,
  };
  return { def, report };
}

/** Printed sources only, in order (one source: a single document with its title band; several: cover + contents). */
export function buildPrintedDoc(inputs: PrintedPdfInput[], o: DualDocOptions): { def: TDocumentDefinitions; report: DualDocReport } {
  return buildDualDoc(inputs.map((source) => ({ kind: "printed" as const, source })), o);
}

// ── Worker protocol (the `dual` request of lib/vnotes/pdf/pdf.worker.ts) ──
export interface DualPdfRequest { id: number; dual: DualDocPart[]; options: DualDocOptions }
