/**
 * Hint quality report and baseline tool (Phase 5, agent B). Reads the real content (SQL questions, Python exercises, Daily guided
 * exercises, Projects, with authored enrichment merged) and the rules in src/site/lib/learning/hintQuality.ts.
 *
 *   cd frontend
 *   npx vite-node scripts/qa/hint-quality-report.ts                     # write ../docs/DATAFORGE_HINT_QUALITY_REPORT.md
 *   npx vite-node scripts/qa/hint-quality-report.ts --shrink-baseline   # drop baseline entries that no longer occur (never adds), then report
 *   npx vite-node scripts/qa/hint-quality-report.ts --write-baseline    # (re)create the baseline from today's violations (coordinator only)
 *   npx vite-node scripts/qa/hint-quality-report.ts --check             # exit 1 when there is a violation outside the baseline or a stale entry
 *
 * vite-node comes with vitest (Node 22 compatible). Nothing is fetched; nothing outside docs/ and the baseline file is written.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadHintCorpus, projectsSummary } from "../../src/test/hintCorpus";
import { QUALITY, analyse, claimsHints, emptyBaseline, gate, type Baseline, type Rule, type Violation } from "../../src/site/lib/learning/hintQuality";
import { stagedHints } from "../../src/site/lib/learning/hintStages";
import type { ExerciseDef } from "../../src/site/workspace/types";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BASELINE = resolve(ROOT, "src/test/fixtures/hint-quality-baseline.json");
const REPORT = resolve(ROOT, "../docs/DATAFORGE_HINT_QUALITY_REPORT.md");
const RULES: Rule[] = ["leak", "duplicate", "missing", "order", "short", "generic"];
const args = new Set(process.argv.slice(2));

const readBaseline = (): Baseline => (existsSync(BASELINE) ? { ...emptyBaseline(), ...JSON.parse(readFileSync(BASELINE, "utf8")) } : emptyBaseline());
const domainOf = (id: string) => (id.startsWith("sql:") ? "SQL" : id.startsWith("py:") ? "Python" : "Daily");

/** Facts that are true of a whole source collapse to one wildcard entry; everything else is one entry per violation. */
function entriesFor(rule: Rule, vs: Violation[], daily: ExerciseDef[]): string[] {
  const keys = vs.filter((v) => v.rule === rule).map((v) => v.key);
  const wild: string[] = [];
  const whole = (where: string) => {
    const withIt = keys.filter((k) => k.startsWith("daily:") && k.endsWith(`@${where}`));
    const claims = daily.filter(claimsHints).length;
    if (withIt.length && withIt.length === (where === "L1" ? daily.filter((d) => d.hints.some((h) => h.level === 1)).length : claims)) wild.push(`daily:*@${where}`);
  };
  if (rule === "missing") whole("explanation");
  if (rule === "generic") whole("L1");
  const covered = (k: string) => wild.some((x) => { const [pre, suf] = x.split("*"); return k.startsWith(pre) && k.endsWith(suf); });
  return [...wild, ...keys.filter((k) => !covered(k))].sort();
}

const corpus = await loadHintCorpus();
const base = readBaseline();
const violations = analyse(corpus.all, base.duplicateAllow);

if (args.has("--write-baseline")) {
  const next = emptyBaseline();
  next.duplicateAllow = base.duplicateAllow;
  for (const r of RULES) next[r] = entriesFor(r, violations, corpus.daily);
  writeFileSync(BASELINE, JSON.stringify(next, null, 1) + "\n");
  console.log(`baseline written: ${RULES.map((r) => `${r} ${next[r].length}`).join(", ")}`);
}
if (args.has("--shrink-baseline")) {
  const g = gate(violations, base);
  const stale = new Set(g.stale.map((s) => `${s.rule}|${s.entry}`));
  const next: Baseline = { ...base };
  for (const r of RULES) next[r] = base[r].filter((e) => !stale.has(`${r}|${e}`));
  writeFileSync(BASELINE, JSON.stringify(next, null, 1) + "\n");
  console.log(`baseline shrunk: removed ${g.stale.length} stale entr${g.stale.length === 1 ? "y" : "ies"}`);
}

const current = readBaseline();
const g = gate(violations, current);
if (args.has("--check")) {
  for (const v of g.fresh) console.error(`NEW ${v.rule} ${v.key}: ${v.detail}`);
  for (const s of g.stale) console.error(`STALE ${s.rule} ${s.entry}`);
  if (g.fresh.length || g.stale.length) process.exit(1);
  console.log("hint quality: no new violations, no stale baseline entries");
  process.exit(0);
}

// ── report ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const projects = await projectsSummary();
const DOMAINS: { name: string; items: ExerciseDef[] }[] = [{ name: "SQL", items: corpus.sql }, { name: "Python", items: corpus.python }, { name: "Daily (guided)", items: corpus.daily }];
const DIFFS = ["Easy", "Medium", "Hard"] as const;
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "-");
const lvl = (ex: ExerciseDef, l: number) => ex.hints.some((h) => h.level === l && h.body.trim());
const byItem = new Map<string, Set<string>>();
for (const v of violations) { const s = byItem.get(v.id) ?? new Set(); s.add(v.rule); byItem.set(v.id, s); }
const out: string[] = [];
const w = (s = "") => out.push(s);
const row = (cells: (string | number)[]) => `| ${cells.join(" | ")} |`;

w("# DataForge hint quality report");
w();
w("Generated from the real content by `frontend/scripts/qa/hint-quality-report.ts`. Do not edit by hand. Regenerate:");
w();
w("```");
w("cd frontend && npx vite-node scripts/qa/hint-quality-report.ts");
w("```");
w();
w("Rules live in `frontend/src/site/lib/learning/hintQuality.ts`; the same code is the unit test (`frontend/src/test/siteHintQuality.test.ts`) and the gate against `frontend/src/test/fixtures/hint-quality-baseline.json`. The corpus is what a learner gets: converters in `workspace/sources/*` plus merged enrichment (`content/workspace/enrichment/*.json`, " + corpus.enrichedIds.size + " items).");
w();
w("## 1. Corpus");
w();
w(row(["Domain", "Items", "With an authored hint (level 2 to 4)", "Enriched by hand", "Explanation present"]));
w(row(["---", "---:", "---:", "---:", "---:"]));
for (const d of DOMAINS) w(row([d.name, d.items.length, d.items.filter(claimsHints).length, d.items.filter((e) => corpus.enrichedIds.has(e.id)).length, d.items.filter((e) => e.solution?.explanation?.trim()).length]));
w();
w(`Daily: ${corpus.dailyIndependent + corpus.dailyWrittenIndependent} independent exercises (${corpus.dailyIndependent} runnable, ${corpus.dailyWrittenIndependent} written) have no hints by policy; ${corpus.dailyWrittenGuided} guided written exercises are self-assessed and have no ladder. Not authored here; listed so the gap is visible.`);
w();
w("## 2. Rule definitions and thresholds");
w();
w("| Rule | Definition |");
w("| --- | --- |");
w(`| Q.leak | A hint at level 1 to 4 (stages 1 to 3) leaks when it contains the whole normalised solution; or quotes one solution statement of at least ${QUALITY.leak.statementChars} normalised characters (SQL: a \`;\`-terminated statement, Python: a code line); or quotes at least ${QUALITY.leak.pairCount} distinct solution lines of at least ${QUALITY.leak.pairChars} characters; or its code (fences and inline code) repeats at least ${QUALITY.leak.coverage * 100}% of the solution's ordered token pairs (solutions with at least ${QUALITY.leak.minSolutionPairs} pairs). |`);
w(`| Q.duplicate | The same normalised hint (at least ${QUALITY.duplicate.minChars} characters), or the same prose line or bullet (at least ${QUALITY.duplicate.minLineChars} characters, code fences excluded), on more than one item, unless listed in \`duplicateAllow\` with a reason. |`);
w("| Q.missing | An item with an authored hint lacks stage 1 (level 1), stage 2 (level 2), stage 3 (level 3: the structure hint; level 4 refines it), stage 4 (reference solution) or the explanation (why the solution works). |");
w(`| Q.order | Stage 3 (levels 3 and 4 together) has fewer than ${QUALITY.orderTolerance * 100}% of the words of stage 2: the help got less specific. |`);
w(`| Q.short | A level 2 to 4 hint has fewer words than the minimum for its difficulty (Easy ${QUALITY.minWords.Easy}, Medium ${QUALITY.minWords.Medium}, Hard ${QUALITY.minWords.Hard}). |`);
w("| Q.generic | A stage 1 hint is the converter's template (\"This question practises ...\") or a hint starts with a generic opener (\"Think about\", \"Consider\", \"Use the\", ...) and has fewer than " + QUALITY.genericOpener.maxWords + " words. |");
w();
w("## 3. Stage coverage by domain and difficulty");
w();
w("Items lacking each stage (of items in the group). Stage 3 counts only when level 3 exists.");
w();
w(row(["Domain", "Difficulty", "Items", "No stage 1", "No stage 2", "No stage 3", "No solution", "No explanation"]));
w(row(["---", "---", "---:", "---:", "---:", "---:", "---:", "---:"]));
for (const d of DOMAINS) {
  for (const diff of DIFFS) {
    const xs = d.items.filter((e) => e.difficulty === diff);
    if (!xs.length) continue;
    const n = (f: (e: ExerciseDef) => boolean) => { const c = xs.filter(f).length; return `${c} (${pct(c, xs.length)})`; };
    w(row([d.name, diff, xs.length, n((e) => !lvl(e, 1)), n((e) => !lvl(e, 2)), n((e) => !lvl(e, 3)), n((e) => !e.solution?.code?.trim()), n((e) => !e.solution?.explanation?.trim())]));
  }
}
w();
w("Daily guided exercises carry no difficulty; they are all labelled Easy by the converter.");
w();
w("## 4. Violations by domain, rule and difficulty");
w();
w(row(["Domain", "Difficulty", ...RULES.map((r) => `Q.${r}`)]));
w(row(["---", "---", ...RULES.map(() => "---:")]));
for (const d of DOMAINS) {
  const ids = new Map(d.items.map((e) => [e.id, e.difficulty]));
  for (const diff of DIFFS) {
    if (!d.items.some((e) => e.difficulty === diff)) continue;
    w(row([d.name, diff, ...RULES.map((r) => violations.filter((v) => v.rule === r && ids.get(v.id) === diff).length)]));
  }
}
w();
w(`Total ${violations.length} violations. Baseline allows ${g.allowed.length}; not allowed (would fail the test): ${g.fresh.length}; stale baseline entries: ${g.stale.length}.`);
w();

const section = (title: string, rule: Rule, filter: (v: Violation) => boolean, max: number) => {
  const vs = violations.filter((v) => v.rule === rule && filter(v));
  w(`### ${title} (${vs.length})`);
  w();
  if (!vs.length) { w("None."); w(); return; }
  w(row(["Key", "Detail"]));
  w(row(["---", "---"]));
  for (const v of vs.slice(0, max)) w(row([`\`${v.key}\``, v.detail.replace(/\|/g, "/")]));
  if (vs.length > max) w(`\n... and ${vs.length - max} more (run the script with \`--check\` for the full list, or read the baseline).`);
  w();
};

w("## 5. Leaks (stage 1 to 3 hint gives the solution away)");
w();
section("SQL", "leak", (v) => v.id.startsWith("sql:"), 60);
section("Python", "leak", (v) => v.id.startsWith("py:"), 60);
section("Daily (guided)", "leak", (v) => v.id.startsWith("daily:"), 25);
w("## 6. Duplicates");
w();
w(`Allowed with a reason: ${current.duplicateAllow.length ? current.duplicateAllow.map((a) => `"${a.text.slice(0, 60)}" (${a.reason})`).join("; ") : "none"}.`);
w();
section("SQL", "duplicate", (v) => v.id.startsWith("sql:"), 40);
section("Python", "duplicate", (v) => v.id.startsWith("py:"), 40);
section("Daily (guided)", "duplicate", (v) => v.id.startsWith("daily:"), 40);
w("## 7. Missing stages and explanations");
w();
const miss = violations.filter((v) => v.rule === "missing");
w(row(["Domain", "Stage 1", "Stage 2", "Stage 3", "Stage 4", "Explanation"]));
w(row(["---", "---:", "---:", "---:", "---:", "---:"]));
for (const dn of ["SQL", "Python", "Daily"]) w(row([dn, ...["stage1", "stage2", "stage3", "stage4", "explanation"].map((x) => miss.filter((v) => domainOf(v.id) === dn && v.where === x).length)]));
w();
w("## 8. Generic and thin hints");
w();
const gen = violations.filter((v) => v.rule === "generic");
w(row(["Domain", "Template or generic opener", "Too short for difficulty (Q.short)", "Specificity drops (Q.order)"]));
w(row(["---", "---:", "---:", "---:"]));
for (const dn of ["SQL", "Python", "Daily"]) w(row([dn, gen.filter((v) => domainOf(v.id) === dn).length, violations.filter((v) => v.rule === "short" && domainOf(v.id) === dn).length, violations.filter((v) => v.rule === "order" && domainOf(v.id) === dn).length]));
w();
w("## 9. Daily and Projects gaps");
w();
w(`- Daily: ${corpus.daily.length} guided runnable exercises have exactly the authored hints shown above; stage 1 is the converter's topic line, there is no explanation field on any Daily exercise (the stage 4 explanation is empty), and the last hint often quotes solution code (section 5). ${corpus.dailyIndependent + corpus.dailyWrittenIndependent} independent exercises have no hints by policy.`);
w(`- Projects: ${projects.tasks} tasks in ${projects.projects} projects (${Object.entries(projects.byType).map(([k, n]) => `${k} ${n}`).join(", ")}). ${projects.withSolution} have a stored solution, ${projects.withHints} have hints (the task model has no hint field), ${projects.withExplanation} Python tasks have an explanation, ${projects.decisionWithWhy} decision tasks explain every option.`);
w("- Not authored here (policy and scope): Daily independent hints, Daily explanations, Project hints.");
w();
w("## 10. Work list for content (SQL and Python), hardest first");
w();
w("Items with at least one violation, Hard then Medium then Easy. Rules: L leak, D duplicate, M missing stage, O order, S short, G generic. Generic-only items are omitted (see section 8).");
w();
const L: Record<Rule, string> = { leak: "L", duplicate: "D", missing: "M", order: "O", short: "S", generic: "G" };
for (const d of DOMAINS.slice(0, 2)) {
  w(`### ${d.name}`);
  w();
  w(row(["Item", "Difficulty", "Rules"]));
  w(row(["---", "---", "---"]));
  const rank = { Hard: 0, Medium: 1, Easy: 2 };
  const items = d.items.filter((e) => [...(byItem.get(e.id) ?? [])].some((r) => r !== "generic")).sort((a, b) => rank[a.difficulty] - rank[b.difficulty] || a.id.localeCompare(b.id));
  for (const e of items) w(row([`\`${e.id}\``, e.difficulty, [...(byItem.get(e.id) ?? [])].filter((r) => r !== "generic").map((r) => L[r]).join(" ")]));
  w();
}
w("## 11. Ladder shape sample");
w();
const sample = corpus.sql.find((e) => e.hints.length >= 4);
if (sample) { w(`Staged ladder of \`${sample.id}\` (as both help panels render it): ${stagedHints(sample).map((h) => `level ${h.level} = stage ${h.stage}${h.kind === "solution" ? " (solution + explanation)" : ""}`).join(", ")}.`); w(); }

w("## 12. Accepted debt (what the baseline allows today)");
w();
w("The gate in `siteHintQuality.test.ts` is a ratchet, not a pass mark: a NEW violation fails, a stale baseline entry fails, and the baseline only shrinks. \"The gate passes\" therefore means \"no violation outside the baseline\". It does NOT mean the content meets contract rule 6 (a hint at stage 1 to 3 must not contain the answer); every entry below is a known breach that was accepted for Phase 5 and is listed so it stays visible.");
w();
w(row(["Rule", "Baseline entries", "SQL", "Python", "Daily", "What it is"]));
w(row(["---", "---:", "---:", "---:", "---:", "---"]));
const WHAT: Record<Rule, string> = {
  leak: "A stage 1 to 3 hint quotes or repeats the solution (Python level 4, which is stage 3; Daily guided last hints).",
  generic: "A stage 1 hint is the converter's template or a thin generic opener (Daily guided and Python).",
  duplicate: "The same hint or prose line on more than one item.",
  short: "A hint under the minimum word count for its difficulty.",
  missing: "A required stage or the explanation is absent (Daily has no explanation field).",
  order: "Stage 3 is less specific than stage 2.",
};
for (const r of ["leak", "generic", "duplicate", "short", "missing", "order"] as Rule[]) {
  const es = current[r];
  w(row([`Q.${r}`, es.length, es.filter((e) => domainOf(e) === "SQL").length, es.filter((e) => domainOf(e) === "Python").length, es.filter((e) => domainOf(e) === "Daily").length, WHAT[r]]));
}
w();
w("Plan to shrink it (content owners; each step is verified by executing the item, never by editing the baseline by hand):");
w();
w("1. Leaks first, Python then Daily: rewrite the stage 3 hint of each listed item to the shape of the answer with blanks, then run `--shrink-baseline` to drop the entries that no longer occur. The work list in section 10 is ordered Hard, Medium, Easy.");
w("2. Daily guided: add an explanation field and a stage 1 concept hint per exercise (the converter's topic line is what makes most generic entries), then shrink.");
w("3. Duplicates: give each repeated hint item-specific wording, or add it to `duplicateAllow` with a reason when the repetition is correct.");
w("4. Short hints and the one missing explanation: extend to the difficulty minimum.");
w("5. A new item must not add an entry: `--check` fails on anything outside the baseline. Never run `--write-baseline` to make a failure go away.");
w();
w("Related data note (not a content rule): before Phase 5, a saved Python `SolveSession.hints` held a COUNT of hints opened; from Phase 5 it holds the highest ladder LEVEL, and level 1 (concept) is not help (`isHelpedLevel`). Historical Python solves that used exactly one hint therefore read as independent now. There is no migration, by decision: the old value cannot be told apart from a level, and changing history would be a guess.");
w();

writeFileSync(REPORT, out.join("\n") + "\n");
console.log(`report written: ${REPORT} (${violations.length} violations, ${g.fresh.length} outside baseline, ${g.stale.length} stale)`);
