// @vitest-environment node
// E-01 / D9: a project page as the build step writes it (server HTML plus the embedded __PAGE__ JSON, built the same way as
// scripts/build-site.mjs) carries no reference solution, hidden Python test or decision answer. The page fetches the full project
// (loadFullProject) on a check, an answer or a reveal. Client-side grading is a documented limit: the answers are still in the
// JavaScript chunk a determined learner can read; they are no longer in view-source.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { render, setJsonFetcher } from "../site/entry-server";
import { isRedactedTask, loadAllProjects, loadFullProject, publicProject, type Project } from "../site/lib/projects";

beforeAll(() => { setJsonFetcher(async (p) => JSON.parse(await readFile(join(__dirname, "../../public", p), "utf8"))); });

/** The prerendered document's text, as build-site.mjs assembles it (index and topics are kept out of each page there too). */
async function prerendered(path: string): Promise<string> {
  const { html, page } = await render(path);
  const { index: _i, topics: _t, ...rest } = page.data as unknown as Record<string, unknown>;
  return html + JSON.stringify({ ...page, data: rest });
}
const linesOf = (s: string) => new Set(s.split("\n").map((l) => l.trim()));
/** Whole lines of a reference that appear as a whole line nowhere else in the project (instructions, starter, check, body). */
function ownLines(p: Project, text: string, also: string[]): string[] {
  const elsewhere = linesOf([p.body, ...also].join("\n"));
  return text.split("\n").map((l) => l.trim()).filter((l) => l.length > 24 && !elsewhere.has(l));
}
/** The document as whole lines: JSON escapes are undone so a solution line would stand on its own line. */
const docLines = (doc: string) => linesOf(doc.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\u003c/g, "<").replace(/<[^>]+>/g, "\n"));

let projects: Project[];
beforeAll(async () => { projects = await loadAllProjects(); });

describe("prerendered project pages", () => {
  it.each(["sales-analytics-pipeline", "capstone-retail-analytics", "pyspark-transformation", "csv-to-postgres-etl"])("%s: no solution, hidden test or decision answer in the HTML", async (slug) => {
    const p = projects.find((x) => x.slug === slug)!;
    const doc = await prerendered(`/projects-lab/${slug}`);
    const plain = docLines(doc);
    let checked = 0;
    for (const t of p.tasks) {
      if (t.type === "sql" || t.type === "python") {
        // Later tasks often reuse an earlier step's reference in their starter (it is the given part there), so every visible
        // field of every task of the project counts as "shown elsewhere".
        const others = p.tasks.flatMap((x) => [x.instructions, "starter" in x ? x.starter : "", x.type === "sql" ? x.check : x.type === "python" ? x.tests : "", x.type === "checklist" ? x.items.join("\n") : "", x.type === "decision" ? x.options.join("\n") : ""]);
        for (const line of ownLines(p, t.solution, others)) { expect(plain.has(line), `${slug}/${t.id} solution: ${line}`).toBe(false); checked++; }
        if (t.type === "python" && t.hidden) for (const line of ownLines(p, t.hidden, others)) { expect(plain.has(line), `${slug}/${t.id} hidden: ${line}`).toBe(false); checked++; }
      }
      if (t.type === "decision") {
        for (const why of t.why) { expect(doc.includes(JSON.stringify(why).slice(1, -1)), `${slug}/${t.id} why`).toBe(false); checked++; }
      }
    }
    expect(checked).toBeGreaterThan(5);
    expect(doc).not.toMatch(/"answer":\s*[0-9]/);
    expect(doc).not.toMatch(/"solution":"[^"]/);
    expect(doc).not.toMatch(/"hidden":/);
  });

  it("a known solution string from a project file is not in its prerendered page", async () => {
    // From content/projects/sales-analytics-pipeline.md, task rep-attainment: a line of the reference shown in no starter.
    const known = "ROUND(100 * COALESCE(a.actual_amount, 0) / t.target_amount, 1) AS attainment_pct";
    const p = projects.find((x) => x.slug === "sales-analytics-pipeline")!;
    const t = p.tasks.find((x) => x.id === "rep-attainment")!;
    expect("solution" in t && t.solution.includes(known)).toBe(true);
    for (const x of p.tasks) expect("starter" in x && x.starter.includes(known), x.id).toBe(false);
    const doc = await prerendered("/projects-lab/sales-analytics-pipeline");
    expect(doc).toContain("Sales analytics pipeline");
    expect(doc).not.toContain(known);
  });
});

describe("redaction and the full project", () => {
  it("every task of every project is redacted in the public copy, and SQL checks stay so the browser can grade", () => {
    for (const p of projects) {
      const pub = publicProject(p);
      expect(pub.tasks.map((t) => t.id)).toEqual(p.tasks.map((t) => t.id));
      for (const [i, t] of pub.tasks.entries()) {
        if (t.type === "checklist") continue;
        expect(isRedactedTask(t), `${p.slug}/${t.id}`).toBe(true);
        expect(isRedactedTask(p.tasks[i]), `${p.slug}/${t.id} full`).toBe(false);
        if (t.type === "sql") expect(t.check).toBe((p.tasks[i] as typeof t).check);
      }
    }
  });

  it("each project file is named after its slug, so loadFullProject fetches only that file", async () => {
    for (const p of projects) {
      const full = await loadFullProject(p.slug);
      expect(full?.slug).toBe(p.slug);
      expect(full?.tasks).toEqual(p.tasks);
    }
  });
});
