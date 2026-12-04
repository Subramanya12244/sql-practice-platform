// Phase 5 (agent F): cost of the learning data layer on a worst-case learning history.
//   cd frontend && npx vite-node scripts/qa/phase5-perf.ts [--runs 30] [--json out.json]
// No browser: it runs the real modules in Node with an in-memory localStorage. Numbers are medians of N runs on this
// machine (Node, not a phone: multiply by 4 to 6 for a low-end device). Report, not a test: it never fails the build.
//
// What is measured, on a record with: 150 SQL questions, 1000 events (the cap), 300 sessions (the cap), 50 mocks,
// and UNCAPPED maps of 2000 mistakes, 2000 revision items, 2000 daily day records (the maps have no cap in code).
//   stringify   JSON.stringify(progress): the cost inside every write()
//   setItem     localStorage.setItem of that text (Node memory: the browser's disk cost is higher and is not measured)
//   read parts  JSON.parse + validateProgress + migrateProgress: what read() does once per page load
//   validate    validateProgress alone
//   merge       mergeProgress(local, rows, state, mocks): every sign-in, focus and state push
//   toState     progressToState + stringify: what is uploaded in profiles.state on each push
//   recordAttempt / appendEvent: one full write path call (nextEvents + write + stringify + setItem)
//   topicRows   the existing derived analytics over 150 SQL items and 170 Python items
//   events      pruneEvents/mergeEvents on 50,000 events (a cap check on a hostile or very old import)
import { writeFileSync } from "node:fs";

const store = new Map<string, string>();
const ls = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = ls;
g.window = { addEventListener() {}, removeEventListener() {}, localStorage: ls };
g.document = { addEventListener() {}, removeEventListener() {}, visibilityState: "visible", hidden: false };

const args = process.argv.slice(2);
const flag = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const RUNS = Number(flag("--runs", "30"));

const t0 = Date.parse("2026-12-01T10:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

function median(a: number[]): number { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }
function bench(fn: () => unknown, runs = RUNS): { ms: number; max: number } {
  fn(); // warm up
  const t: number[] = [];
  for (let i = 0; i < runs; i++) { const s = performance.now(); fn(); t.push(performance.now() - s); }
  return { ms: Math.round(median(t) * 100) / 100, max: Math.round(Math.max(...t) * 100) / 100 };
}
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

async function main() {
  const progressMod = await import("../../src/site/lib/progress");
  const accountMod = await import("../../src/site/lib/account");
  const validateMod = await import("../../src/site/lib/progressValidate");
  const eventsMod = await import("../../src/site/lib/learning/events");
  const analytics = await import("../../src/site/lib/solveAnalytics");
  type Progress = import("../../src/site/lib/progress").Progress;

  const topics = ["joins", "window-functions", "aggregation", "subqueries", "cte", "dates", "strings", "sets"];
  const questions: Progress["questions"] = {};
  for (let n = 1; n <= 150; n++) {
    questions[n] = { attempts: 1 + (n % 5), solvedAt: n % 3 ? iso(t0 - n * 3_600_000) : undefined, lastSql: "select a, b, c\nfrom t\nwhere x > 1\n".repeat(8), practiced: true, hintLevel: n % 4, startedAt: iso(t0 - n * 7_200_000), solveSec: 300 + n, errorKinds: { "Wrong result": 2, "Column not grouped": 1 } };
  }
  const events = Array.from({ length: 1000 }, (_, i) => ({ id: `${(t0 + i * 60_000).toString(36)}.${i.toString(36)}`, at: iso(t0 - 1_000_000_000 + i * 600_000), ref: `sql:${(i % 150) + 1}`, t: (["attempt", "hint", "attempt", "reveal", "check"] as const)[i % 5], ok: i % 2 === 0, kind: "Wrong result", lvl: 2, sec: 40, sid: "sess-" + (i % 300) }));
  const sessions = Array.from({ length: 300 }, (_, i) => ({ id: `s${i}`, kind: "sql" as const, ref: `sql:${(i % 150) + 1}`, startedAt: iso(t0 - i * 7_200_000), endedAt: iso(t0 - i * 7_200_000 + 600_000), activeSec: 500, attempts: 3, executions: 6, hints: 1, status: (i % 2 ? "solved" : "abandoned") as "solved" | "abandoned", difficulty: ["Easy", "Medium", "Hard"][i % 3], topic: topics[i % topics.length] }));
  const mk = (nm: number, nr: number, nd: number) => build(nm, nr, nd);
  function build(nm: number, nr: number, nd: number) {
  const mistakes = Object.fromEntries(Array.from({ length: nm }, (_, i) => [`daily:d${i}#g${i % 4}`, { ref: `daily:d${i}#g${i % 4}`, kind: "sql" as const, topic: topics[i % topics.length], categories: { "wrong-output": 3, names: 1 }, count: 4, runErrors: 2, firstAt: iso(t0 - i * 3_600_000), lastAt: iso(t0 - i * 1_800_000) }]));
  const history = Array.from({ length: 20 }, (_, i) => ({ at: iso(t0 - i * 86_400_000), ok: i % 2 === 0, rev: true, late: false }));
  const revision = Object.fromEntries(Array.from({ length: nr }, (_, i) => [`day:d${i}`, { due: "2026-12-10", interval: 7, streak: 2, stage: 2, last: iso(t0), history }]));
  const days = Object.fromEntries(Array.from({ length: nd }, (_, i) => [`d${String(i).padStart(4, "0")}`, { theory: true, attempted: ["g1", "g2"], passed: ["g1"], examples: ["e1"], check: { best: 0.9, last: 0.8, at: iso(t0) }, drafts: { g1: "select 1\n".repeat(40) }, startedAt: iso(t0), lastVisit: iso(t0) }]));
  const mocks = Array.from({ length: 50 }, (_, i) => ({ date: iso(t0 - i * 86_400_000), solved: 3, total: 5, usedSec: 900, durationMin: 20, topics: topics.map((t) => ({ topic: t, label: t, solved: 1, total: 2 })) }));
  const rec: Progress = { version: 1, questions, activeDays: Array.from({ length: 400 }, (_, i) => iso(t0 - i * 86_400_000).slice(0, 10)).sort(), cards: {}, mocks, lessons: Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`py:ex${i}`, iso(t0)])), migrations: ["q98-142-to-q147-191"], revision, sessions, mistakes, daily: { startedOn: "2026-01-01", days }, events, tzOffsetMin: 330 };
  return { rec, mistakes, revision, days, mocks, events, sessions };
  }
  const { rec: worst, mistakes, revision, days, mocks } = mk(2000, 2000, 2000);
  const heavy = mk(300, 400, 120).rec; // a learner after months: realistic upper end
  const heavyNoEvents: Progress = { ...heavy, events: undefined };

  const text = JSON.stringify(worst);
  const stateText = JSON.stringify(accountMod.progressToState(worst));
  const rows = accountMod.progressToRows(worst);
  const mockRows = mocks.map(accountMod.mockToRow);
  const out: Record<string, unknown> = {};
  const row = (k: string, v: unknown) => { out[k] = v; console.log(k.padEnd(34), typeof v === "object" ? JSON.stringify(v) : v); };

  console.log(`Phase 5 data-layer perf: ${RUNS} runs, medians (ms). Node ${process.version}.\n`);
  row("record size (JSON)", kb(text.length));
  row("  of which events (1000)", kb(JSON.stringify(events).length));
  row("  of which mistakes (2000)", kb(JSON.stringify(mistakes).length));
  row("  of which revision (2000)", kb(JSON.stringify(revision).length));
  row("  of which daily (2000 days)", kb(JSON.stringify(days).length));
  row("  of which sessions (300)", kb(JSON.stringify(sessions).length));
  row("profiles.state upload size", kb(stateText.length));
  // Browsers cap localStorage near 5 MB per origin, counted in characters (5,242,880) in Chrome and Firefox; Safari similar.
  const QUOTA = 5 * 1024 * 1024;
  row("worst case vs 5 MB quota", `${(text.length / QUOTA * 100).toFixed(0)} % of ${QUOTA} chars (other sqlp.* keys share the same quota)`);
  const heavyText = JSON.stringify(heavy);
  row("heavy learner (300 mistakes, 400 revision, 120 days)", `${kb(heavyText.length)} = ${(heavyText.length / QUOTA * 100).toFixed(1)} % of quota; without events ${kb(JSON.stringify(heavyNoEvents).length)}`);
  row("heavy learner stringify", bench(() => JSON.stringify(heavy)));
  row("heavy learner mergeProgress", bench(() => accountMod.mergeProgress(heavy, accountMod.progressToRows(heavy), JSON.parse(JSON.stringify(accountMod.progressToState(heavy))), mockRows)));
  row("heavy learner mergeProgress, no events", bench(() => accountMod.mergeProgress(heavyNoEvents, accountMod.progressToRows(heavyNoEvents), JSON.parse(JSON.stringify(accountMod.progressToState(heavyNoEvents))), mockRows)));
  row("state upload heavy / no events", `${kb(JSON.stringify(accountMod.progressToState(heavy)).length)} / ${kb(JSON.stringify(accountMod.progressToState(heavyNoEvents)).length)}`);
  row("stringify", bench(() => JSON.stringify(worst)));
  row("setItem", bench(() => ls.setItem("sqlp.public.progress", text)));
  row("parse", bench(() => JSON.parse(text)));
  row("validateProgress", bench(() => validateMod.validateProgress(worst)));
  row("read parts (parse+validate+migrate)", bench(() => { const p = JSON.parse(text); validateMod.validateProgress(p); progressMod.migrateProgress({ ...p, migrations: p.migrations ?? [] }); }));
  row("mergeProgress", bench(() => accountMod.mergeProgress(worst, rows, JSON.parse(stateText), mockRows)));
  row("progressToState + stringify", bench(() => JSON.stringify(accountMod.progressToState(worst))));
  row("mergeEvents 1000 + 1000", bench(() => eventsMod.mergeEvents(events, events.map((e) => ({ ...e, id: e.id + "b" })))));
  row("validateEvents 1000", bench(() => eventsMod.validateEvents(events)));

  progressMod.replaceProgress(worst);
  let n = 0;
  row("recordAttempt (full write path)", bench(() => { n++; progressMod.recordAttempt((n % 150) + 1, `select ${n}`, false, "Wrong result"); }, Math.min(RUNS, 20)));
  row("appendEvent (full write path)", bench(() => { n++; eventsMod.appendEvent({ ref: `sql:${(n % 150) + 1}`, t: "hint", lvl: (n % 4) + 1, at: iso(Date.now() + n * 3000) }); }, Math.min(RUNS, 20)));

  const index = Array.from({ length: 150 }, (_, i) => ({ number: i + 1, title: `Q${i + 1}`, difficulty: ["Easy", "Medium", "Hard"][i % 3], topic: topics[i % topics.length], concepts: [] }));
  const exercises = Array.from({ length: 170 }, (_, i) => ({ slug: `ex${i}`, code: `P${i}`, title: `P${i}`, description: "", difficulty: ["Easy", "Medium", "Hard"][i % 3], category: ["fundamentals", "dsa", "processing", "files", "etl", "advanced"][i % 6], concepts: [], skill: "parsing", tags: [] }));
  const pyStats = Object.fromEntries(exercises.map((e, i) => [e.slug, { attempts: 3, passes: i % 2, lastAt: iso(t0), lastOk: i % 2 === 0 }]));
  try {
    row("topicRows (existing analytics)", bench(() => analytics.topicRows({ index, exercises, progress: worst, pyStats, sessions } as never)));
  } catch (e) {
    row("topicRows (existing analytics)", `skipped: ${(e as Error).message}`);
  }

  // Hostile or very old import: 50,000 events must be cut to the cap quickly.
  const huge = Array.from({ length: 50_000 }, (_, i) => ({ id: `h${i}`, at: iso(t0 - 100_000_000 + i * 1000), ref: "sql:1", t: "attempt" as const, ok: true }));
  row("pruneEvents 50,000 -> cap", bench(() => eventsMod.pruneEvents(huge, new Date(t0)), 5));
  row("mergeEvents 50,000 + 1000", bench(() => eventsMod.mergeEvents(huge, events, new Date(t0)), 5));
  row("events kept after prune", eventsMod.pruneEvents(huge, new Date(t0)).length);

  const jsonPath = flag("--json", "");
  if (jsonPath) writeFileSync(jsonPath, JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
