#!/usr/bin/env node
// Summarise Playwright JSON reports: totals, every test that needed a retry ("flaky": failed first, passed on retry), every
// failure, and the slowest tests with their per-attempt durations. Writes Markdown to $GITHUB_STEP_SUMMARY when it is set (and
// always to stdout) and prints a GitHub `::warning::` for each retry-dependent pass, so a pass that needed a retry is visible
// on the run page. It never changes the exit status of the tests: it exits 0 unless a report cannot be read.
//
//   PLAYWRIGHT_JSON_OUTPUT_NAME=pw-gate.json npx playwright test ... --reporter=list,json
//   node scripts/playwright-summary.mjs "Browser gate" pw-gate.json [more.json ...]
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const [title = "Playwright", ...files] = process.argv.slice(2);
if (!files.length) {
  console.error("usage: node scripts/playwright-summary.mjs <title> <report.json> [...]");
  process.exit(2);
}

const rows = [];
const walk = (suite, file) => {
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const attempts = (t.results ?? []).map((r) => ({ status: r.status, ms: r.duration ?? 0, error: r.error?.message ?? r.errors?.[0]?.message ?? "" }));
      rows.push({ file: spec.file ?? file, title: spec.title, project: t.projectName, outcome: t.status, attempts });
    }
  }
  for (const s of suite.suites ?? []) walk(s, s.file ?? file);
};

const missing = [];
for (const f of files) {
  if (!existsSync(f)) { missing.push(f); continue; }
  const report = JSON.parse(readFileSync(f, "utf8"));
  for (const s of report.suites ?? []) walk(s, s.file);
  for (const e of report.errors ?? []) rows.push({ file: f, title: "(run error)", project: "-", outcome: "unexpected", attempts: [{ status: "failed", ms: 0, error: e.message ?? String(e) }] });
}

const count = (o) => rows.filter((r) => r.outcome === o).length;
const fmt = (ms) => (ms >= 60_000 ? `${(ms / 60_000).toFixed(1)} min` : `${(ms / 1000).toFixed(1)} s`);
const firstLine = (s) => s.replace(/\u001b\[[0-9;]*m/g, "").split("\n").find((l) => l.trim()) ?? "";
const name = (r) => `${r.file}: ${r.title} [${r.project}]`;
const total = rows.reduce((n, r) => n + r.attempts.reduce((m, a) => m + a.ms, 0), 0);
const flaky = rows.filter((r) => r.outcome === "flaky");
const failed = rows.filter((r) => r.outcome === "unexpected");

const md = [
  `### ${title}`,
  "",
  `| passed first time | passed only on retry | failed | skipped | test time |`,
  `|---|---|---|---|---|`,
  `| ${count("expected")} | ${flaky.length} | ${failed.length} | ${count("skipped")} | ${fmt(total)} |`,
  "",
];
if (missing.length) md.push(`Report file(s) not found (the test command did not get far enough to write them): ${missing.join(", ")}`, "");
if (flaky.length) {
  md.push("**Passed only on retry** (a retry-dependent pass: triage it, see docs/production/CI_AND_REGRESSION.md):", "");
  for (const r of flaky) md.push(`- ${name(r)}: ${r.attempts.map((a) => `${a.status} ${fmt(a.ms)}`).join(", then ")}. First error: \`${firstLine(r.attempts[0]?.error ?? "").slice(0, 200)}\``);
  md.push("");
}
if (failed.length) {
  md.push("**Failed:**", "");
  for (const r of failed) md.push(`- ${name(r)}: ${r.attempts.map((a) => `${a.status} ${fmt(a.ms)}`).join(", then ")}. \`${firstLine(r.attempts.at(-1)?.error ?? "").slice(0, 200)}\``);
  md.push("");
}
const slow = [...rows].filter((r) => r.attempts.length).sort((a, b) => b.attempts.reduce((n, x) => n + x.ms, 0) - a.attempts.reduce((n, x) => n + x.ms, 0)).slice(0, 10);
if (slow.length) {
  md.push("<details><summary>Slowest tests</summary>", "", "| test | attempts |", "|---|---|");
  for (const r of slow) md.push(`| ${name(r).replace(/\|/g, "\\|")} | ${r.attempts.map((a) => `${a.status} ${fmt(a.ms)}`).join(", ")} |`);
  md.push("", "</details>", "");
}

const text = md.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
for (const r of flaky) console.log(`::warning title=Passed only on retry::${name(r)}`);
process.exit(0);
