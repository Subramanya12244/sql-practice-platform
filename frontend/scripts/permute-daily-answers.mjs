// DL-026: one-off, deterministic permutation of the Daily knowledge-check options.
//
// The answer key was position-biased (65% of correct answers were option B). This script reorders the four options of
// every check in src/site/content/daily/days/*.json and remaps `answer`, with a fixed seed, so the result can be
// reproduced and reviewed. It edits the files as text, moving the original string literals, so nothing else in a file
// changes (formatting, escapes, key order).
//
//   node scripts/permute-daily-answers.mjs --dry     print the before/after statistics, write nothing
//   node scripts/permute-daily-answers.mjs           rewrite the files in place
//
// Run it ONCE. A second run permutes the already permuted files again (different, still balanced, still valid), so
// it refuses to write when the answers are already balanced unless --force is given.
//
// Rules:
//  - Per path (common, analyst, engineer) the new answer positions come from a seeded shuffled deck of 0,1,2,3, so each
//    position gets 25% of the answers (within one question per path).
//  - The other options are shuffled with the same seeded generator.
//  - PIN_TAIL lists, by hand review, the checks that contain options which refer to their siblings ("Both", "Neither",
//    "Either"). The last N options of those checks keep their order and stay last; the others are permuted before them.
//  - No explanation or option refers to a position or a letter any more (reworded by hand before this ran), so any
//    permutation is safe for the rest. src/test/siteDailyAnswers.test.ts keeps it that way.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SEED = "dataforge-dl026-2026";
const here = dirname(fileURLToPath(import.meta.url));
const daysDir = join(here, "../src/site/content/daily/days");
const curriculum = JSON.parse(readFileSync(join(here, "../src/site/content/daily/curriculum.json"), "utf8"));
const pathOf = new Map(curriculum.days.map((d) => [d.id, d.path]));

/** day:check -> how many of the LAST options stay last, in order (they refer to their siblings). */
export const PIN_TAIL = {
  "a129:c2": 2, // "Either, they are always equal", "An error, because AVERAGE needs a measure"
  "a154:c1": 2, // "Both labels", "NULL"
  "d077:c2": 2, // "Both, pandas keeps the ambiguity", "It raises an error"
  "d090:c5": 2, // "Both: identical topics in a different order", the last pairing
  "e133:c3": 2, // "Both", "Neither"
  "e142:c2": 2, // "Both read the same amount", "Neither; indexes are required"
  "e155:c2": 2, // "Either", "None, it needs a volume"
  "e168:c3": 2, // "Both", "Neither"
  "e175:c5": 1, // "both reasons"
  "e176:c1": 1, // "Either; the fact table does not care"
};

// mulberry32 over an FNV-1a hash of the seed text
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seedText) => { let a = hash(seedText); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffle = (arr, r) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** End index (exclusive) of the JSON value that starts at `start` (an object or array), string-aware. */
function endOf(text, start) {
  let depth = 0, inStr = false;
  for (let k = start; k < text.length; k++) {
    const ch = text[k];
    if (inStr) { if (ch === "\\") k++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") { depth--; if (depth === 0) return k + 1; }
  }
  throw new Error("unbalanced JSON");
}
/** Raw string literals (with their quotes) of a JSON array of strings. */
function stringTokens(arrText) {
  const out = [];
  for (let k = 0; k < arrText.length; k++) {
    if (arrText[k] !== '"') continue;
    let e = k + 1;
    while (arrText[e] !== '"') { if (arrText[e] === "\\") e++; e++; }
    out.push(arrText.slice(k, e + 1)); k = e;
  }
  return out;
}

const files = readdirSync(daysDir).filter((f) => f.endsWith(".json")).sort();
const plan = []; // one entry per check, in file order
for (const f of files) {
  const day = f.replace(".json", "");
  const data = JSON.parse(readFileSync(join(daysDir, f), "utf8"));
  for (const c of data.checks ?? []) plan.push({ file: f, day, id: c.id, path: pathOf.get(day), n: c.options.length, answer: c.answer });
}

// Seeded decks of target positions, one per path.
const decks = {};
for (const p of ["common", "analyst", "engineer"]) {
  const r = rng(`${SEED}:deck:${p}`);
  const need = plan.filter((q) => q.path === p).length;
  const deck = [];
  while (deck.length < need) deck.push(...shuffle([0, 1, 2, 3], r));
  decks[p] = deck.slice(0, need);
}
const used = { common: 0, analyst: 0, engineer: 0 };
const newOrder = new Map(); // "day:check" -> array of original indices in new order
for (const q of plan) {
  if (q.n !== 4) throw new Error(`${q.day}:${q.id} has ${q.n} options`);
  const key = `${q.day}:${q.id}`;
  const tail = PIN_TAIL[key] ?? 0;
  const free = q.n - tail;                          // permutable slots 0..free-1
  const r = rng(`${SEED}:${key}`);
  let target = decks[q.path][used[q.path]++];
  if (target >= free) target = Math.floor(r() * free);
  const pinnedIdx = Array.from({ length: tail }, (_, i) => free + i);
  const movable = Array.from({ length: free }, (_, i) => i);
  if (q.answer >= free) throw new Error(`${key}: the correct option is pinned`);
  const others = shuffle(movable.filter((i) => i !== q.answer), r);
  const order = [];
  for (let slot = 0; slot < free; slot++) order.push(slot === target ? q.answer : others.shift());
  newOrder.set(key, [...order, ...pinnedIdx]);
}

const stats = (rows) => {
  const out = {};
  for (const p of ["common", "analyst", "engineer", "all"]) {
    const rs = rows.filter((x) => p === "all" || x.path === p);
    const c = [0, 0, 0, 0];
    let longest = 0;
    for (const x of rs) {
      c[x.answer]++;
      const L = x.options.map((o) => o.length);
      if (L.every((l, i) => i === x.answer || l < L[x.answer])) longest++;
    }
    out[p] = { n: rs.length, answerIndex: c.map((v) => `${((100 * v) / rs.length).toFixed(1)}%`).join(" "), longestIsCorrect: `${((100 * longest) / rs.length).toFixed(1)}%` };
  }
  return out;
};
const readRows = () => files.flatMap((f) => { const day = f.replace(".json", ""); return JSON.parse(readFileSync(join(daysDir, f), "utf8")).checks.map((c) => ({ ...c, day, path: pathOf.get(day) })); });

const before = readRows();
const args = new Set(process.argv.slice(2));
const maxShare = Math.max(...[0, 1, 2, 3].map((i) => before.filter((x) => x.answer === i).length / before.length));
if (!args.has("--dry") && !args.has("--force") && maxShare < 0.4) {
  console.error("Answers already look balanced (largest share < 40%): refusing to permute again. Use --force to override.");
  process.exit(1);
}

const permuted = new Map(); // file -> new text
for (const f of files) {
  const day = f.replace(".json", "");
  let text = readFileSync(join(daysDir, f), "utf8");
  const data = JSON.parse(text);
  for (const c of data.checks ?? []) {
    const order = newOrder.get(`${day}:${c.id}`);
    const checksAt = text.indexOf('"checks"');
    const idAt = text.indexOf(`"id": "${c.id}"`, checksAt);
    const objStart = text.lastIndexOf("{", idAt);
    const objEnd = endOf(text, objStart);
    let obj = text.slice(objStart, objEnd);
    // options array
    const optKey = obj.indexOf('"options"');
    const arrStart = obj.indexOf("[", optKey);
    const arrEnd = endOf(obj, arrStart);
    const arrText = obj.slice(arrStart, arrEnd);
    const tokens = stringTokens(arrText);
    if (tokens.length !== order.length) throw new Error(`${day}:${c.id}: token count`);
    const picked = order.map((i) => tokens[i]);
    let rebuilt;
    if (arrText.includes("\n")) {
      const firstLine = arrText.slice(arrText.indexOf("\n") + 1).match(/^[ \t]*/)[0];
      const closing = arrText.slice(arrText.lastIndexOf("\n") + 1, arrText.length - 1);
      rebuilt = `[\n${picked.map((t) => firstLine + t).join(",\n")}\n${closing}]`;
    } else {
      rebuilt = `[${picked.join(", ")}]`;
    }
    obj = obj.slice(0, arrStart) + rebuilt + obj.slice(arrEnd);
    // answer
    const newAnswer = order.indexOf(c.answer);
    const answerRe = /("answer"\s*:\s*)(\d+)/;
    if (!answerRe.test(obj)) throw new Error(`${day}:${c.id}: no answer`);
    obj = obj.replace(answerRe, (_m, a) => `${a}${newAnswer}`);
    text = text.slice(0, objStart) + obj + text.slice(objEnd);
  }
  permuted.set(f, text);
}

// Verify before writing: same options per check, answer still points at the same text.
const bySrc = new Map(before.map((x) => [`${x.day}:${x.id}`, x]));
const afterRows = [];
for (const [f, text] of permuted) {
  const day = f.replace(".json", "");
  for (const c of JSON.parse(text).checks ?? []) {
    const old = bySrc.get(`${day}:${c.id}`);
    if (JSON.stringify([...c.options].sort()) !== JSON.stringify([...old.options].sort())) throw new Error(`${day}:${c.id}: options changed`);
    if (c.options[c.answer] !== old.options[old.answer]) throw new Error(`${day}:${c.id}: answer text changed`);
    afterRows.push({ ...c, day, path: pathOf.get(day) });
  }
}
console.log("before", JSON.stringify(stats(before), null, 1));
console.log("after", JSON.stringify(stats(afterRows), null, 1));
if (args.has("--dry")) { console.log("dry run: nothing written"); process.exit(0); }
for (const [f, text] of permuted) writeFileSync(join(daysDir, f), text);
console.log(`rewrote ${permuted.size} files, ${afterRows.length} checks`);
