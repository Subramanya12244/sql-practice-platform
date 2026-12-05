// @vitest-environment node
// Phase 6 stage 5: the lab item catalogue (`src/site/content/lab/items.json`) is generated from the content and must equal it,
// so it cannot drift. Regenerate with LAB_ITEMS_WRITE=1 TZ=UTC npx vitest run src/test/siteLabItems.test.ts.
//
// Topic rules (documented in docs/roadmap/PHASE6_INTEGRATION_NOTES.md):
//   case:<id>#<task>   the task's own `topic` and `difficulty` (authored, CaseTask).
//   debug:<id>         the challenge's own `topic` and `difficulty` (authored, DebugChallengeDoc).
//   pipe:<id>#<stage>  only the learner-written stages, `transform` and `analyse`, of each bundled scenario: topic `sql:etl`,
//                      difficulty Medium (scenarios carry no difficulty). Extract, Validate and Load run on bundled data and are
//                      recorded as events but are not catalogue items (no learner work of their own to grade).
//   cap:<slug>#<task>  automated tasks of the capstone projects (a project whose dataset is a lab dataset `ds-<slug>`): Python
//                      tasks `python:etl`; SQL tasks under the `### Validate` heading `sql:validation`, every other SQL task
//                      `sql:etl`; difficulty from the project level (difficultyOf).
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LAB_REF, type CaseStudyDoc, type DebugChallengeDoc } from "../site/lib/lab/contract";
import { SCENARIOS } from "../site/lib/lab/pipeline/scenarios";
import { labDatasetSlug, parseProject } from "../site/lib/projects";
import { difficultyOf, isTopicId, topicById, TOPICS } from "../site/lib/learning/topics";
import { LAB_ITEMS, LAB_ITEMS_VERSION, labItem, labItemPath, isLabRef, type LabItem } from "../site/lib/lab/items";

const ROOT = path.resolve(__dirname, "../site");
const FILE = path.join(ROOT, "content/lab/items.json");
const json = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const files = (dir: string, re: RegExp) => readdirSync(path.join(ROOT, dir)).filter((f) => re.test(f)).sort();
const domainOf = (topic: string) => topic.split(":")[0] as LabItem["domain"];

function build(): LabItem[] {
  const out: LabItem[] = [];
  const item = (ref: string, topic: string, difficulty: string, title: string) => out.push({ ref, topic, difficulty: difficultyOf(difficulty), domain: domainOf(topic), title });
  for (const f of files("content/cases", /\.json$/)) {
    const c = json<CaseStudyDoc>(path.join(ROOT, "content/cases", f));
    for (const t of c.tasks) item(`case:${c.id}#${t.id}`, t.topic, t.difficulty, `${c.title}: ${t.title}`);
  }
  for (const f of files("content/debug", /^(py|sql)-.*\.json$/)) {
    const d = json<DebugChallengeDoc>(path.join(ROOT, "content/debug", f));
    item(`debug:${d.id}`, d.topic, d.difficulty, d.title);
  }
  for (const s of [...SCENARIOS].sort((a, b) => a.id.localeCompare(b.id))) {
    item(`pipe:${s.id}#transform`, "sql:etl", "Medium", `${s.title}: Transform`);
    item(`pipe:${s.id}#analyse`, "sql:etl", "Medium", `${s.title}: Analyse`);
  }
  for (const f of files("content/projects", /\.md$/)) {
    const raw = readFileSync(path.join(ROOT, "content/projects", f), "utf8");
    const p = parseProject(raw, f.replace(/\.md$/, ""));
    if (!labDatasetSlug(p.dataset)) continue;
    for (const t of p.tasks) {
      if (t.type === "checklist") continue;
      const at = raw.indexOf(`"id": "${t.id}"`);
      expect(at, `${p.slug}#${t.id} found in the markdown`).toBeGreaterThan(0);
      const heading = [...raw.slice(0, at).matchAll(/^### (.+)$/gm)].pop()?.[1].trim() ?? "";
      const topic = t.type === "python" ? "python:etl" : /^validate$/i.test(heading) ? "sql:validation" : "sql:etl";
      item(`cap:${p.slug}#${t.id}`, topic, p.level, `${p.title}: ${t.title}`);
    }
  }
  return out;
}

const built = build();
if (process.env.LAB_ITEMS_WRITE === "1") {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, `${JSON.stringify({ v: LAB_ITEMS_VERSION, items: built })}\n`);
}

describe("lab item catalogue (content/lab/items.json)", () => {
  it("equals the catalogue generated from the content (no drift)", () => {
    expect(json<{ v: number; items: LabItem[] }>(FILE)).toEqual({ v: LAB_ITEMS_VERSION, items: built });
    expect(LAB_ITEMS).toEqual(built);
  });

  it("counts: 60 case tasks, 30 debugging challenges, 6 pipeline stages, 42 capstone tasks", () => {
    const by = (p: string) => LAB_ITEMS.filter((i) => i.ref.startsWith(p)).length;
    expect([by("case:"), by("debug:"), by("pipe:"), by("cap:")]).toEqual([60, 30, 6, 42]);
  });

  it("every ref is a LAB_REF, unique, and its topic is a taxonomy topic of the same domain", () => {
    expect(new Set(LAB_ITEMS.map((i) => i.ref)).size).toBe(LAB_ITEMS.length);
    for (const i of LAB_ITEMS) {
      expect(LAB_REF.test(i.ref), i.ref).toBe(true);
      expect(isLabRef(i.ref)).toBe(true);
      expect(isTopicId(i.topic), `${i.ref} ${i.topic}`).toBe(true);
      expect(topicById(i.topic)!.domain).toBe(i.domain);
    }
  });

  it("every lab topic in the taxonomy has items; LAB_TOPIC_PROPOSALS without items were not added", () => {
    const labTopics = TOPICS.filter((t) => ["sql:etl", "sql:validation", "sql:modelling", "sql:window-business", "python:pipeline-design"].includes(t.id));
    expect(labTopics.map((t) => t.id).sort()).toEqual(["python:pipeline-design", "sql:etl", "sql:validation", "sql:window-business"]);
    const count = (id: string) => LAB_ITEMS.filter((i) => i.topic === id).length;
    expect(Object.fromEntries(labTopics.map((t) => [t.id, count(t.id)]))).toEqual({ "sql:etl": 36, "sql:validation": 12, "sql:window-business": 1, "python:pipeline-design": 1 });
  });

  it("lookups and links", () => {
    expect(labItem("debug:sql-region-order-count")?.topic).toBeTruthy();
    expect(labItem("sql:1")).toBeUndefined();
    expect(isLabRef("sql:1")).toBe(false);
    expect(labItemPath("debug:sql-region-order-count")).toBe("/lab/debug/sql-region-order-count");
    expect(labItemPath("case:sales-top-products#revenue-by-category")).toBe("/lab/cases/sales-top-products");
    expect(labItemPath("pipe:orders#transform")).toBe("/lab/pipeline");
    expect(labItemPath("cap:capstone-retail-analytics#extract-order-lines")).toBe("/projects-lab/capstone-retail-analytics");
  });

  it("stays small (gzip under 5 KB; it is only in lazy chunks)", () => {
    expect(gzipSync(readFileSync(FILE), { level: 9 }).length).toBeLessThan(5 * 1024);
  });

  it("every lab ref in a dataset's related list exists in the catalogue", () => {
    for (const slug of readdirSync(path.join(ROOT, "content/datasets"))) {
      const doc = json<{ related: string[] }>(path.join(ROOT, "content/datasets", slug, "dataset.json"));
      for (const ref of doc.related) if (LAB_REF.test(ref)) expect(labItem(ref), `${slug}: ${ref}`).toBeDefined();
    }
  });
});
