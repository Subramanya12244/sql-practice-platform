// Day-wise audit of Daily Learning, read from the real curriculum and lesson files (never from earlier reports).
//   node scripts/daily-daywise-audit.mjs                 print the summary, exit 1 if any broken mapping/route is found
//   node scripts/daily-daywise-audit.mjs --write-doc     also write docs/audit/DATAFORGE_DAILY_LEARNING_CONTENT_COVERAGE.md
//   node scripts/daily-daywise-audit.mjs --json out.json write every day's metrics
// A route is 180 days long: days 1-90 are common, days 91-180 are the Data Analyst or the Data Engineer path.
// Status per entry: missing (no lesson file) | partial (file exists but a required piece is absent or empty) | complete.
// "complete" means structurally complete (every required section non-empty, at least one example, guided exercise, independent
// exercise and check question). It is not a claim about teaching quality or that the code ran; that is the job of
// src/test/siteDaily.test.ts (every example output and exercise solution is executed there).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { curriculum, dailyDir } from "./daily-lib.mjs";
import { parseExamples, splitSections } from "./daily-lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const REQ = ["Objectives", "Understand", "Syntax and key functions", "Learn by example", "Real-world applications", "Daily review", "Revision task", "Next-day preparation"];
const dayDir = path.join(dailyDir, "days");
const files = new Set(fs.readdirSync(dayDir));
const words = (s) => (s ?? "").split(/\s+/).filter(Boolean).length;
const sha = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);
const href = (d) => (d.path === "common" ? `/daily/day/${d.day}` : `/daily/${d.path}/day/${d.day}`);
const PREFIX = { common: "d", analyst: "a", engineer: "e" };

const phases = new Map(curriculum.phases.map((p) => [p.id, p]));
const byId = new Map(curriculum.days.map((d) => [d.id, d]));
const problems = []; // { kind, id, text }
const flag = (kind, id, text) => problems.push({ kind, id, text });

// ── Curriculum structure ────────────────────────────────────────────────
const routes = {};
for (const p of ["common", "analyst", "engineer"]) {
  const list = curriculum.days.filter((d) => d.path === p);
  list.forEach((d, i) => {
    const want = p === "common" ? i + 1 : 91 + i;
    if (d.day !== want) flag("mapping", d.id, `day ${d.day} at position ${i + 1} of ${p} (expected ${want})`);
    if (!d.id.startsWith(PREFIX[p]) || Number(d.id.slice(1)) !== d.day) flag("mapping", d.id, `id does not match ${PREFIX[p]}${String(d.day).padStart(3, "0")}`);
    const ph = phases.get(d.phase);
    if (!ph) flag("mapping", d.id, `unknown phase ${d.phase}`);
    else {
      if (ph.path !== p) flag("mapping", d.id, `phase ${d.phase} belongs to ${ph.path}`);
      if (d.day < ph.firstDay || d.day > ph.lastDay) flag("mapping", d.id, `day ${d.day} outside phase ${d.phase} (${ph.firstDay}-${ph.lastDay})`);
    }
  });
  routes[p] = list;
}
if (routes.common.length !== 90 || routes.analyst.length !== 90 || routes.engineer.length !== 90) flag("mapping", "-", "a path does not have exactly 90 days");
for (const ph of curriculum.phases) {
  const n = curriculum.days.filter((d) => d.phase === ph.id).length;
  if (n !== ph.lastDay - ph.firstDay + 1) flag("mapping", ph.id, `phase lists ${n} days but spans ${ph.firstDay}-${ph.lastDay}`);
}
const seenRoutes = new Map();
for (const d of curriculum.days) {
  const r = href(d);
  if (seenRoutes.has(r)) flag("route", d.id, `route ${r} also used by ${seenRoutes.get(r)}`);
  seenRoutes.set(r, d.id);
  for (const q of d.prerequisites) {
    const t = byId.get(q);
    if (!t) { flag("prerequisite", d.id, `unknown prerequisite ${q}`); continue; }
    if (t.path !== "common" && t.path !== d.path) flag("prerequisite", d.id, `${q} is on the ${t.path} path`);
    const order = (x) => (x.path === "common" ? x.day : x.day);
    if (order(t) >= order(d)) flag("prerequisite", d.id, `${q} (day ${t.day}) is not earlier than day ${d.day}`);
  }
}

// ── Per-day content ─────────────────────────────────────────────────────
const rows = [];
const shingles = new Map();
const mdHash = new Map();
for (const d of curriculum.days) {
  const hasMd = files.has(`${d.id}.md`);
  const hasJson = files.has(`${d.id}.json`);
  const row = { id: d.id, day: d.day, path: d.path, title: d.title, kind: d.kind, phase: d.phase, route: href(d), minutes: d.minutes, status: "missing", gaps: [], sections: 0, theoryWords: 0, examples: 0, guided: 0, independent: 0, checks: 0, objectives: 0, links: 0, prerequisites: d.prerequisites.length };
  if (!hasMd || !hasJson) {
    row.gaps.push(`${hasMd ? "" : "lesson .md"}${!hasMd && !hasJson ? " and " : ""}${hasJson ? "" : "exercise .json"} absent`);
    rows.push(row);
    flag("missing", d.id, row.gaps[0]);
    continue;
  }
  const md = fs.readFileSync(path.join(dayDir, `${d.id}.md`), "utf8");
  let extras;
  try { extras = JSON.parse(fs.readFileSync(path.join(dayDir, `${d.id}.json`), "utf8")); } catch (e) { row.gaps.push(`invalid JSON: ${e.message}`); rows.push({ ...row, status: "partial" }); flag("content", d.id, `invalid JSON`); continue; }
  if (extras.id !== d.id) { row.gaps.push(`json id is ${extras.id}`); flag("mapping", d.id, `exercise file id ${extras.id}`); }
  const sections = splitSections(md);
  for (const s of REQ) if (!sections[s]?.trim()) row.gaps.push(`section "${s}" ${sections[s] === undefined ? "absent" : "empty"}`);
  row.sections = REQ.filter((s) => sections[s]?.trim()).length;
  row.theoryWords = words((sections["Understand"] ?? "").replace(/```[\s\S]*?```/g, ""));
  row.objectives = (sections["Objectives"] ?? "").split("\n").filter((l) => l.startsWith("- ")).length;
  row.examples = parseExamples(sections["Learn by example"] ?? "").length;
  row.guided = extras.guided?.length ?? 0;
  row.independent = extras.independent?.length ?? 0;
  row.checks = extras.checks?.length ?? 0;
  row.links = Object.values(extras.links ?? {}).flat().length;
  if (!row.objectives) row.gaps.push("no objectives listed");
  if (!row.examples) row.gaps.push("no runnable example");
  if (!row.guided) row.gaps.push("no guided exercise");
  if (!row.independent) row.gaps.push("no independent exercise");
  if (!row.checks) row.gaps.push("no knowledge-check question");
  const t = extras.time ?? {};
  const sum = (t.theory ?? 0) + (t.examples ?? 0) + (t.guided ?? 0) + (t.independent ?? 0) + (t.review ?? 0);
  if (sum !== d.minutes) row.gaps.push(`time budget ${sum} min differs from planned ${d.minutes} min`);
  row.status = row.gaps.length ? "partial" : "complete";
  if (row.gaps.length) flag("content", d.id, row.gaps.join("; "));
  rows.push(row);
  mdHash.set(d.id, sha(md));
  const w = (sections["Understand"] ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + 5 <= w.length; i++) set.add(w.slice(i, i + 5).join(" "));
  shingles.set(d.id, set);
}

// ── Duplicates ──────────────────────────────────────────────────────────
const dupExact = [];
const seenHash = new Map();
for (const [id, h] of mdHash) { if (seenHash.has(h)) dupExact.push([seenHash.get(h), id]); else seenHash.set(h, id); }
const dupNear = [];
const ids = [...shingles.keys()];
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  const a = shingles.get(ids[i]), b = shingles.get(ids[j]);
  if (a.size < 40 || b.size < 40) continue;
  let inter = 0; for (const x of a) if (b.has(x)) inter++;
  const jac = inter / (a.size + b.size - inter);
  if (jac >= 0.5) dupNear.push([ids[i], ids[j], Math.round(jac * 100)]);
}
const titleGroups = new Map();
for (const d of curriculum.days) (titleGroups.get(d.title) ?? titleGroups.set(d.title, []).get(d.title)).push(d.id);
const dupTitles = [...titleGroups.entries()].filter(([, v]) => v.length > 1);
for (const [a, b] of dupExact) flag("duplicate", b, `lesson text identical to ${a}`);

// ── Summary ─────────────────────────────────────────────────────────────
const count = (list, s) => list.filter((r) => r.status === s).length;
const summary = {};
for (const p of ["common", "analyst", "engineer"]) {
  const l = rows.filter((r) => r.path === p);
  summary[p] = { entries: l.length, complete: count(l, "complete"), partial: count(l, "partial"), missing: count(l, "missing") };
}
const route = (p) => ({ complete: summary.common.complete + summary[p].complete, partial: summary.common.partial + summary[p].partial, missing: summary.common.missing + summary[p].missing });
const hard = problems.filter((p) => ["mapping", "route", "prerequisite", "duplicate"].includes(p.kind));

console.log(JSON.stringify({ summary, analystRoute: route("analyst"), engineerRoute: route("engineer"), dupExact: dupExact.length, dupNear: dupNear.length, dupTitles: dupTitles.length, problems: problems.length, hard: hard.length }, null, 1));
if (arg("--json")) fs.writeFileSync(arg("--json"), JSON.stringify({ summary, rows, problems, dupExact, dupNear, dupTitles }, null, 1));

if (process.argv.includes("--write-doc")) {
  const out = path.join(here, "../../docs/audit/DATAFORGE_DAILY_LEARNING_CONTENT_COVERAGE.md");
  const L = [];
  L.push("# Daily Learning: content coverage", "", `Generated by \`frontend/scripts/daily-daywise-audit.mjs\` from the curriculum and lesson files on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand; re-run the script.`, "");
  L.push("A **complete** lesson has every required section non-empty plus at least one runnable example, guided exercise, independent exercise and knowledge-check question. That is a structural statement only. Whether each example output and exercise solution is correct is verified separately by `src/test/siteDaily.test.ts`, and the status below is not inflated by it.", "");
  L.push("## Summary", "", "| Part of the programme | Entries | Complete | Partial | Missing |", "|---|---:|---:|---:|---:|");
  const names = { common: "Common core, days 1-90", analyst: "Data Analyst, days 91-180", engineer: "Data Engineer, days 91-180" };
  for (const p of ["common", "analyst", "engineer"]) L.push(`| ${names[p]} | ${summary[p].entries} | ${summary[p].complete} | ${summary[p].partial} | ${summary[p].missing} |`);
  L.push("", "| Full route a learner follows | Days | Complete | Partial | Missing |", "|---|---:|---:|---:|---:|");
  for (const p of ["analyst", "engineer"]) { const r = route(p); L.push(`| Common core + ${p === "analyst" ? "Data Analyst" : "Data Engineer"} | 180 | ${r.complete} | ${r.partial} | ${r.missing} |`); }
  L.push("", `- Curriculum entries: ${curriculum.days.length} (180 days on each route; days 1-90 are shared).`);
  L.push(`- Routes: ${seenRoutes.size} distinct, ${problems.filter((p) => p.kind === "route").length} collisions. Common days open at \`/daily/day/N\`; branch days at \`/daily/analyst/day/N\` and \`/daily/engineer/day/N\`.`);
  L.push(`- Broken mappings (id, day number, phase range, prerequisite targets, file ids): ${problems.filter((p) => ["mapping", "prerequisite"].includes(p.kind)).length}.`);
  L.push(`- Missing lessons: ${rows.filter((r) => r.status === "missing").length}. Partial lessons: ${rows.filter((r) => r.status === "partial").length}.`);
  L.push(`- Identical lesson text: ${dupExact.length} pair(s). Near-identical theory (5-word shingle similarity of at least 50%): ${dupNear.length} pair(s).`);
  L.push(`- Titles used twice: ${dupTitles.length} (listed below). Each is on a different path, so no route is ambiguous.`, "");
  L.push("## Problems found", "");
  if (!problems.length) L.push("None. Every one of the 270 entries maps to a route, a lesson file and an exercise file, and passes the structural checks above.", "");
  else { L.push("| Kind | Entry | Detail |", "|---|---|---|"); for (const p of problems) L.push(`| ${p.kind} | ${p.id} | ${p.text.replace(/\|/g, "/")} |`); L.push(""); }
  L.push("## Duplicates", "");
  L.push("### Titles used on more than one entry", "", ...(dupTitles.length ? dupTitles.map(([t, v]) => `- "${t}": ${v.join(", ")}`) : ["None."]), "");
  L.push("### Near-identical theory text", "", ...(dupNear.length ? ["| A | B | Similarity |", "|---|---|---:|", ...dupNear.map(([a, b, j]) => `| ${a} | ${b} | ${j}% |`)] : ["None at the 50% threshold."]), "");
  L.push("## Every entry", "", "| Day | Id | Route | Title | Status | Sections | Objectives | Theory words | Examples | Guided | Independent | Checks | Prereqs |", "|---:|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const r of rows) L.push(`| ${r.day} | ${r.id} | \`${r.route}\` | ${r.title.replace(/\|/g, "/")} | ${r.status} | ${r.sections}/8 | ${r.objectives} | ${r.theoryWords} | ${r.examples} | ${r.guided} | ${r.independent} | ${r.checks} | ${r.prerequisites} |`);
  L.push("");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, L.join("\n"));
  console.log("wrote", out);
}
process.exit(hard.length ? 1 : 0);
