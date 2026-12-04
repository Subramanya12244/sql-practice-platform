// Markdown table from perf.mjs output. One file: the table. Two files (or one paired file): before/after with ratios.
//   node scripts/qa/perf-table.mjs base.json [after.json]      (a paired file from --dist-b also works as the only argument)
import { readFileSync } from "node:fs";
const load = (f) => JSON.parse(readFileSync(f, "utf8"));
const args = process.argv.slice(2);
let a, b;
if (args.length === 1) { const j = load(args[0]); if (j.paired) { a = j.a; b = j.b; } else a = j; } else { a = load(args[0]); b = load(args[1]); }
const m = (x) => (x == null ? "-" : x);
const cell = (s, k) => (s?.[k] ? `${m(s[k].median)} [${m((s[k].range ?? [])[0])}-${m((s[k].range ?? [])[1])}]` : "-");
console.log(`<!-- ${a.label}${b ? " vs " + b.label : ""}; ${a.runs} runs; machine ${JSON.stringify(a.machine)} -->`);
for (const prof of ["desktop", "mobile"]) {
  console.log(`\n### ${prof}${prof === "mobile" ? " (390x844, 4x CPU)" : " (1440x900)"}\n`);
  const head = ["route", "entry JS raw/gz KB", "entry CSS raw/gz KB", "requests", "JS loaded gz KB", "LCP ms", "CLS", "TBT ms", "long-task ms", "DOM nodes", "heap MB", "frame p95 ms", "power / load"];
  console.log("| " + head.join(" | ") + " |\n| " + head.map(() => "---").join(" | ") + " |");
  const rows = (r, tag) => {
    for (const [route, v] of Object.entries(r.routes)) {
      const s = v[prof]; if (!s) continue; const e = v.entry;
      const kb = (x) => Math.round(x / 1024);
      console.log(`| ${tag ? tag + " " : ""}${route} | ${e?.entryJs ? `${kb(e.entryJs.raw)} / ${kb(e.entryJs.gzip)}` : "-"} | ${e?.entryCss ? `${kb(e.entryCss.raw)} / ${kb(e.entryCss.gzip)}` : "-"} | ${cell(s, "requests")} | ${cell(s, "jsLoadedGzipKB")} | ${cell(s, "lcp")} | ${cell(s, "cls")} | ${cell(s, "tbt")} | ${cell(s, "longTaskMs")} | ${cell(s, "nodes")} | ${cell(s, "heapMB")} | ${cell(s, "frameP95")} | ${s.power?.lowPowerMode ? "LPM " : ""}${s.power?.battery ? s.power.battery + "% " : ""}load ${(s.loadAvgStart ?? [])[0] ?? "?"}->${(s.loadAvgEnd ?? [])[0] ?? "?"} |`);
    }
  };
  rows(a, b ? "A" : ""); if (b) rows(b, "B");
}
