/**
 * Small text helpers shared by the problem-note builders (pure; no DOM).
 * Authored question/exercise text is Markdown with fenced code and numbered lists. Note `md` strings allow only an inline
 * subset (see types.ts `Md`), so block structure is turned into note blocks here instead of being passed through.
 */
import type { NoteBlock, Tone } from "../types";

/** Markdown inline markers removed: for plain-text titles, labels and summaries. */
export const plain = (md: string) =>
  md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/** Clip on a word boundary with an ellipsis. */
export function clip(s: string, n: number): string {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.(–—-]+$/, "")}…`;
}

/** First sentence of a text (plain), clipped. */
export function firstSentence(md: string, n = 90): string {
  const p = plain(md);
  const m = /^(.+?[.!?])(\s|$)/.exec(p);
  return clip(m ? m[1] : p, n);
}

/** Inline-safe Markdown: drop heading markers and raw HTML tags, keep the inline subset. */
export const inline = (md: string) =>
  md.replace(/^#{1,6}\s+/gm, "").replace(/<\/?(?:a|b|i|u|p|br|em|strong|span|div|sub|sup|img|details|summary|code|pre|kbd)\b[^>]*>/gi, "").trim();

export interface MdList { kind: "ordered" | "unordered"; items: string[] }
export type MdPart = { kind: "para"; text: string } | { kind: "code"; lang: string; code: string } | MdList | { kind: "table"; rows: string[][] };

/** Split a Markdown text into paragraphs, fenced code, lists (with their continuation lines) and pipe tables. */
export function mdParts(md: string): MdPart[] {
  const out: MdPart[] = [];
  const lines = md.replace(/\r/g, "").split("\n");
  let para: string[] = [];
  const flush = () => {
    const t = para.join(" ").trim();
    if (t) out.push({ kind: "para", text: t });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^\s*```(\w*)\s*$/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(lines[i++]);
      out.push({ kind: "code", lang: fence[1] || "text", code: body.join("\n").replace(/\s+$/, "") });
      continue;
    }
    if (/^\s*\|/.test(line)) {
      flush();
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      i--;
      out.push({ kind: "table", rows });
      continue;
    }
    const li = /^\s*(\d+[.)]|[-*+])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const ordered = /\d/.test(li[1]);
      const items: string[] = [li[2]];
      while (i + 1 < lines.length) {
        const nx = lines[i + 1];
        const m = /^\s*(\d+[.)]|[-*+])\s+(.*)$/.exec(nx);
        if (m && /\d/.test(m[1]) === ordered && !/^\s{2,}/.test(nx)) { items.push(m[2]); i++; continue; }
        if (m || (nx.trim() && /^\s{2,}/.test(nx))) { items[items.length - 1] += ` ${(m ? m[2] : nx).trim()}`; i++; continue; }
        break;
      }
      out.push({ kind: ordered ? "ordered" : "unordered", items });
      continue;
    }
    if (!line.trim()) flush();
    else para.push(line.trim());
  }
  flush();
  return out;
}

/** Markdown → note blocks: paragraphs → prose, fences → code, lists → bullets, tables → table. */
export function mdBlocks(md: string, opts: { codeLang?: "sql" | "python" | "text"; tone?: Tone } = {}): NoteBlock[] {
  return mdParts(md).map((p): NoteBlock => {
    if (p.kind === "para") return { type: "prose", md: inline(p.text), ...(opts.tone ? { tone: opts.tone } : {}) };
    if (p.kind === "code") return { type: "code", lang: p.lang === "sql" ? "sql" : p.lang === "python" || p.lang === "py" ? "python" : (opts.codeLang ?? "text"), code: p.code };
    if (p.kind === "table") return { type: "table", columns: p.rows[0] ?? [], rows: p.rows.slice(1) };
    return { type: "bullets", style: p.kind === "ordered" ? "number" : "dot", items: p.items.map(inline) };
  });
}

/** A short plain label for a step/flow node from a Markdown sentence. */
export function stepTitle(md: string, n = 64): string {
  const p = plain(md).replace(/^(first|then|next|finally|lastly)[,:]?\s+/i, (m) => m.charAt(0).toUpperCase() + m.slice(1));
  const sentence = /^(.+?)(?:[.:;](\s|$)| — | – )/.exec(p)?.[1] ?? p;
  return clip(sentence, n);
}

/** A steps item: short plain title, plus the full Markdown only when it says more than the title. */
export function step(md: string, n = 64): { title: string; md?: string } {
  const title = stepTitle(md, n);
  return plain(md).replace(/[.:;]$/, "") === title ? { title } : { title, md: inline(md) };
}
