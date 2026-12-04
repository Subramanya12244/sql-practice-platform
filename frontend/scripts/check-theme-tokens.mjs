#!/usr/bin/env node
/**
 * Theme-token audit. Lists hard-coded colours that would ignore the active theme, per file. By default it scans the Studio files
 * (lib/theme, components/studio|theme|motion, the Studio pages, the token and animation CSS); --all scans all of src/**.
 * Prints, exits 0 (add --strict to exit 1 when anything is left).
 *
 *   node scripts/check-theme-tokens.mjs            summary, then per-file counts (Studio files)
 *   node scripts/check-theme-tokens.mjs --all      every file under src/, grouped studio / other
 *   node scripts/check-theme-tokens.mjs --lines    also print each finding (file:line: text)
 *   node scripts/check-theme-tokens.mjs --json     machine-readable
 *   node scripts/check-theme-tokens.mjs --strict   exit 1 if any finding remains in the scanned set
 *
 * Findings: hex literals (#rgb #rrggbb #rrggbbaa), rgb()/rgba()/hsl()/hsla() with numeric arguments, Tailwind white/black colour
 * classes (bg-white, text-black, border-white/10 ...), arbitrary colour classes (bg-[#123456], text-[rgb(...)]) and the default Tailwind
 * palette (bg-slate-900, text-red-500 ...). `rgb(var(--x))` and `var(--x)` are fine.
 *
 * Exempt a line with a `theme-exempt: <reason>` comment on the same line or the line above (a CSS block: put it above the rule).
 * Exempt a whole file with `theme-exempt-file: <reason>` in its first 8 lines. Real exceptions: brand mark colours, illustrations that
 * must not change with the theme, syntax-highlight tables for third-party languages.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const SRC = join(root, "src");
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);

const EXT = new Set([".ts", ".tsx", ".css", ".mjs", ".js", ".jsx"]);
const SKIP_DIR = new Set(["node_modules", "test", "content", "__snapshots__"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (!SKIP_DIR.has(name)) walk(p, out); }
    else if (EXT.has(name.slice(name.lastIndexOf("."))) && !/\.(test|spec)\.|\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

/** The files that belong to the Studios: the set this audit scans by default. Everything else is "other" (shown with --all; the ledger pages
 *  and the visualizers carry their own deliberate palettes, e.g. the six match-group hues, and are not part of the Studio work). */
const STUDIO = [
  /^site\/lib\/theme\//, /^site\/components\/(studio|theme|motion)\//, /^site\/pages\/(ThemeStudioPage|MotionStudio)/, /^site\/lib\/motion-studio\//,
  /^site\/lib\/monacoTheme/, /^contexts\/ThemeContext/, /^components\/ThemeToggle/, /^site\/pages\/SettingsPage/, /^site\/styles\/(tokens|anim)\.css$/,
];
const ownerOf = (rel) => (STUDIO.some((r) => r.test(rel)) ? "studio" : "other");

const HEX = /(?<!(?:error|issue|PR|bug|ticket) )#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g;
const FUNC = /\b(?:rgba?|hsla?)\(\s*[0-9.]/g;
const TW_BW = /(?<![\w-])(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|caret|accent|placeholder|shadow)-(?:white|black)(?:\/\d+)?(?![\w-])/g;
const TW_ARB = /(?<![\w-])(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|caret|accent|shadow)-\[(?:#|rgba?\((?!\s*var\()|hsla?\((?!\s*var\())[^\]]*\]/g; // `accent-[rgb(var(--color-accent))]` is token-driven, not a literal
const TW_PAL = /(?<![\w-])(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|caret|accent|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d+)?(?![\w-])/g;

function scan(file) {
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  if (lines.slice(0, 8).some((l) => l.includes("theme-exempt-file"))) return [];
  const found = [];
  // CSS: the token definition blocks (:root, html.dark, html.light) ARE where colours are allowed to live.
  const isCss = file.endsWith(".css");
  let depth = 0;
  let tokenDepth = -1;
  lines.forEach((line, i) => {
    if (isCss) {
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;
      if (tokenDepth < 0 && opens > 0 && /^\s*(:root|html\.(dark|light)|html\.dark,|:root,)[^{]*\{/.test(line)) tokenDepth = depth;
      const inTokens = tokenDepth >= 0;
      depth += opens - closes;
      if (tokenDepth >= 0 && depth <= tokenDepth) tokenDepth = -1;
      if (inTokens) return;
    }
    if (isCss && /^\s*[.\w#:\[][^:;]*[{,]\s*$/.test(line)) return; // a selector line, not a declaration
    if (line.includes("theme-exempt") || (i > 0 && lines[i - 1].includes("theme-exempt"))) return;
    if (/^\s*(\/\/|\*|\/\*)/.test(line) && !/[#(]/.test(line.replace(/\/\/.*$/, ""))) return; // comment-only lines
    const kinds = [];
    const trimmed = line.replace(/href=["']#[^"']*["']|to=["']#[^"']*["']|url\(#[^)]*\)|["']#[a-z-]+["']/gi, "");
    for (const m of trimmed.matchAll(HEX)) {
      // A fragment id like "#main" is not matched (m is not hex); "#add" / "#fab" style ids are rare: require a digit or 6/8 length to count 3/4-digit.
      const v = m[0];
      if ((v.length === 4 || v.length === 5) && !/\d/.test(v)) continue;
      kinds.push(["hex", v]);
    }
    for (const m of trimmed.matchAll(FUNC)) kinds.push(["func", m[0]]);
    // `bg-accent text-white` (and success/warn/danger fills) is handled globally: site.css maps text-white on those fills to --color-on-accent.
    const filled = /(?<![\w-])bg-(?:accent|success|warn|danger)(?:[ "'`]|$)/.test(trimmed);
    for (const re of [TW_BW, TW_ARB, TW_PAL]) for (const m of trimmed.matchAll(re)) {
      if (filled && m[0] === "text-white") continue;
      kinds.push(["class", m[0]]);
    }
    if (kinds.length) found.push({ line: i + 1, text: line.trim().slice(0, 140), kinds });
  });
  return found;
}

const files = walk(SRC);
const rows = [];
for (const f of files) {
  const rel = relative(SRC, f).split(sep).join("/");
  const owner = ownerOf(rel);
  if (!flag("all") && owner !== "studio") continue;
  const found = scan(f);
  if (found.length) rows.push({ file: rel, owner, count: found.reduce((n, x) => n + x.kinds.length, 0), lines: found });
}
rows.sort((a, b) => a.owner.localeCompare(b.owner) || b.count - a.count);
const byOwner = {};
for (const r of rows) { byOwner[r.owner] ??= { files: 0, findings: 0 }; byOwner[r.owner].files++; byOwner[r.owner].findings += r.count; }
const total = rows.reduce((n, r) => n + r.count, 0);

if (flag("json")) {
  console.log(JSON.stringify({ total, byOwner, files: rows.map((r) => ({ file: r.file, owner: r.owner, count: r.count, ...(flag("lines") ? { lines: r.lines } : {}) })) }, null, 2));
} else {
  console.log(`theme-token audit: ${total} hard-coded colour finding(s) in ${rows.length} file(s) (${files.length} scanned)`);
  for (const [o, v] of Object.entries(byOwner)) console.log(`  owner ${o.padEnd(5)} ${String(v.findings).padStart(5)} in ${v.files} file(s)`);
  let cur = "";
  for (const r of rows) {
    if (r.owner !== cur) { cur = r.owner; console.log(`\n== owner ${cur} ==`); }
    console.log(`${String(r.count).padStart(5)}  ${r.file}`);
    if (flag("lines")) for (const l of r.lines) console.log(`         ${l.line}: ${l.text}`);
  }
  console.log("\nExempt a real exception with a `theme-exempt: reason` comment on the line or the line above.");
}
if (flag("strict") && total > 0) process.exit(1);
