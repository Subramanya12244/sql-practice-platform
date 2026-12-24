/**
 * Shared inline-markdown tokenizer for the Visual Notes subset (types.ts `Md`): **bold**, *italic*, `code`,
 * [label](href). Pure data, no React, no HTML: every renderer (React `Md`, SVG diagram/table text, PDF) consumes
 * the same tokens, so a mark means the same thing everywhere and nothing is ever injected as markup.
 *
 * Started as the original regex in components/vnotes/blocks/Md.tsx; hardened by renderer agent R1 (2026-12-24) after a
 * scan of every handwritten, Knowledge Library and Visual Notes string (docs/dual-format/qa/renderer/R1_REPORT.md):
 *   - Code spans are atomic, also inside emphasis: `**except `COUNT(*)` ...**` is bold with code, not a broken italic.
 *   - Emphasis follows simplified CommonMark flanking rules, so code-like asterisks stay literal: an opener is not preceded
 *     by a letter, digit or `*` and not followed by whitespace (for `*` also not by `*`, `)`, `]`, `}`); a closer is not
 *     preceded by whitespace, `(`, `[`, `{` and not followed by a letter, digit or `*`. So `b1*x1 + b2*x2`, `x**2`,
 *     `COUNT(*) > 1 and COUNT(*)` and `*args/**kwargs` render literally, while `*word*` and `**a phrase**` still mark up.
 *   - One level of nesting: `**bold *italic* bold**` and `*italic **bold** italic*`.
 *   - Backslash escapes outside code spans for the mark characters only: \` \* \[ \] show the character itself (a
 *     doubled backslash is not an escape: Visual Notes prose writes `'\\s+'` literally).
 *     Inside code spans backslashes are literal (`\d+` stays `\d+`). No content used these escapes when they were added.
 *   - Unclosed or malformed marks stay literal text. The tokenizer never produces HTML; renderers emit text nodes only.
 * Every alternative is unambiguous (a backtick or backslash can be consumed only one way), so unclosed marks cannot cause
 * exponential backtracking.
 */

export type LinkKind = "internal" | "external" | "anchor" | "unsafe";

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "strong"; children: InlineToken[] }
  | { type: "em"; children: InlineToken[] }
  | { type: "link"; href: string; kind: LinkKind; children: InlineToken[] };

/** One styled run of plain characters, for renderers that cannot nest (SVG tspans, PDF text runs). */
export interface InlineRun {
  text: string;
  code?: boolean;
  strong?: boolean;
  em?: boolean;
}

const ESC = String.raw`\\[` + "`" + String.raw`*\[\]]`;
/**
 * A code span: CommonMark double-backtick spans first (they may contain single backticks, and one space of padding on
 * each side is dropped: `` `` `a` `` `` is the code `` `a` ``), then single-backtick spans.
 */
const CODE = "``(?!`)(?:[^`\\n]|`(?!`))+?``(?!`)|`[^`\\n]+`";
/** One character of emphasis content: an escape, a whole code span, or one ordinary character (a lone backtick or backslash only where it cannot start a code span or an escape). */
const PIECE = `(?:${ESC}|${CODE}|[^*\\n\`\\\\]|(?!${CODE})\`|\\\\(?![\`*\\[\\]]))`;
const OPEN_L = String.raw`(?<![\p{L}\p{N}*])`;
const CLOSE_R = String.raw`(?![\p{L}\p{N}*])`;
const BODY_END = String.raw`(?<![\s(\[{])`;
const EM_IN = String.raw`\*(?![\s*])` + `${PIECE}+?` + String.raw`(?<!\s)\*`;
const STRONG_IN = String.raw`\*\*(?![\s*])` + `${PIECE}+?` + String.raw`(?<!\s)\*\*`;
const STRONG = `${OPEN_L}\\*\\*(?![\\s*])((?:${EM_IN}|${PIECE})+?)${BODY_END}\\*\\*(?!\\*)`;
const EM = `${OPEN_L}\\*(?![\\s*)\\]}])((?:${STRONG_IN}|${PIECE})+?)${BODY_END}\\*${CLOSE_R}`;
const LINK = String.raw`\[([^\]\n]+)\]\(([^)\s]+)\)`;
// Groups: 1 escape, 2 code, 3 strong body, 4 em body, 5 link label, 6 link href.
const TOKEN = new RegExp(`(${ESC})|(${CODE})|${STRONG}|${EM}|${LINK}`, "gu");

function codeValue(span: string): string {
  if (!span.startsWith("``")) return span.slice(1, -1);
  const v = span.slice(2, -2);
  return v.length > 2 && v.startsWith(" ") && v.endsWith(" ") && v.trim() ? v.slice(1, -1) : v;
}

export function linkKind(href: string): LinkKind {
  if (/^\/(?!\/)/.test(href)) return "internal";
  if (/^#[\w-]*$/.test(href)) return "anchor";
  if (/^https?:\/\//i.test(href)) return "external";
  return "unsafe";
}

export function inlineTokens(src: unknown): InlineToken[] {
  const out: InlineToken[] = [];
  const s = String(src ?? "");
  const text = (value: string) => {
    if (!value) return;
    const prev = out[out.length - 1];
    if (prev?.type === "text") prev.value += value;
    else out.push({ type: "text", value });
  };
  let last = 0;
  for (const m of s.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    text(s.slice(last, at));
    if (m[1]) text(m[1].slice(1));
    else if (m[2]) out.push({ type: "code", value: codeValue(m[2]) });
    else if (m[3] !== undefined) out.push({ type: "strong", children: inlineTokens(m[3]) });
    else if (m[4] !== undefined) out.push({ type: "em", children: inlineTokens(m[4]) });
    else out.push({ type: "link", href: m[6], kind: linkKind(m[6]), children: inlineTokens(m[5]) });
    last = at + m[0].length;
  }
  text(s.slice(last));
  return out;
}

/** The visible characters with all marks removed: for aria labels, text measurement and search. */
export function inlinePlain(src: unknown): string {
  return tokensPlain(inlineTokens(src));
}

export function tokensPlain(tokens: InlineToken[]): string {
  return tokens.map((t) => (t.type === "text" || t.type === "code" ? t.value : tokensPlain(t.children))).join("");
}

/** Flatten to styled runs (links become their label). Adjacent runs with the same style are merged. */
export function inlineRuns(src: unknown): InlineRun[] {
  const out: InlineRun[] = [];
  const walk = (ts: InlineToken[], style: Omit<InlineRun, "text">) => {
    for (const t of ts) {
      if (t.type === "text" || t.type === "code") {
        const run: InlineRun = { text: t.value, ...style, ...(t.type === "code" ? { code: true } : {}) };
        const prev = out[out.length - 1];
        if (prev && !!prev.code === !!run.code && !!prev.strong === !!run.strong && !!prev.em === !!run.em) prev.text += run.text;
        else out.push(run);
      } else if (t.type === "strong") walk(t.children, { ...style, strong: true });
      else if (t.type === "em") walk(t.children, { ...style, em: true });
      else walk(t.children, style);
    }
  };
  walk(inlineTokens(src), {});
  return out;
}
