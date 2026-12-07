// @vitest-environment node
/**
 * Visual Notes for the Phase 6 lab datasets (master audit D-01, D-02). Every example query is re-run in PGlite on the dataset's
 * own rows and must equal the documented answer; the stored result columns, case-study and capstone links and hub metadata in
 * content/vnotes/datasets/generated/lab.json must equal a fresh build. Regenerate: `VN_UPDATE=1 npx vitest run src/test/vnotesLabDatasets`.
 */
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datasetSlugs, loadDataset, toSql } from "../site/lib/lab/datasets/loader";
import type { DatasetDoc } from "../site/lib/lab/contract";
import { setJsonFetcher } from "../site/lib/data";
import { LAB_REQUIRED_SECTIONS, buildLabDatasetNote, labKey, type LabGenerated, type LabStore } from "../site/lib/vnotes/datasets/lab";
import { loadLabDatasetNote } from "../site/lib/vnotes/datasets/labLoad";
import { configureDatasetNotes, datasetProvider } from "../site/lib/vnotes/providers/datasets";
import { metaOf, type NoteBlock, type VisualNote } from "../site/lib/vnotes/types";
import stored from "../site/content/vnotes/datasets/generated/lab.json";
import practiceIndex from "../../public/data/datasets/index.json";

const ROOT = path.resolve(__dirname, "../..");
const UPDATE = process.env.VN_UPDATE === "1";
const STORE_FILE = path.join(ROOT, "src/site/content/vnotes/datasets/generated/lab.json");
const SLUGS = datasetSlugs();
const PRACTICE = new Set((practiceIndex as { id: string }[]).map((d) => d.id));

function walk(blocks: NoteBlock[], f: (b: NoteBlock) => void) {
  for (const b of blocks) {
    f(b);
    if (b.type === "compare") walk([...b.left.blocks, ...b.right.blocks], f);
  }
}

/** Case studies and capstones that use each lab dataset, read from their own files. */
function usesOf(slug: string): Pick<LabGenerated, "cases" | "capstones"> {
  const casesDir = path.join(ROOT, "src/site/content/cases");
  const cases = fs.readdirSync(casesDir).filter((f) => f.endsWith(".json")).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(casesDir, f), "utf8")) as { id: string; dataset: string; title: string; tasks: { title: string }[] })
    .filter((c) => c.dataset === slug).map((c) => ({ id: c.id, title: c.title, tasks: c.tasks.map((t) => t.title) }));
  const projDir = path.join(ROOT, "src/site/content/projects");
  const capstones = fs.readdirSync(projDir).filter((f) => f.endsWith(".md")).sort().flatMap((f) => {
    const text = fs.readFileSync(path.join(projDir, f), "utf8");
    const fm = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
    const get = (k: string) => new RegExp(`^${k}:\\s*(.+)$`, "m").exec(fm)?.[1].trim();
    return get("dataset") === `ds-${slug}` ? [{ slug: get("slug")!, title: get("title")! }] : [];
  });
  return { cases, capstones };
}

const docs = new Map<string, DatasetDoc>();
const dbs: PGlite[] = [];
const fresh: LabStore = { meta: [], datasets: {} };

beforeAll(async () => {
  setJsonFetcher(async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, "public", p), "utf8")));
  configureDatasetNotes(null);
  for (const s of SLUGS) docs.set(s, await loadDataset(s));
}, 120_000);
afterAll(async () => {
  for (const d of dbs) await d.close();
});

describe("lab dataset notes", () => {
  it("there are seven lab datasets", () => {
    expect(SLUGS).toEqual(["customer", "ecommerce", "finance", "hr", "inventory", "logistics", "sales"]);
  });

  for (const slug of ["customer", "ecommerce", "finance", "hr", "inventory", "logistics", "sales"]) {
    it(`${slug}: every example query re-runs in PGlite and equals the documented answer; result columns recorded`, async () => {
      const doc = docs.get(slug)!;
      const pg = new PGlite();
      dbs.push(pg);
      await pg.exec(toSql(doc));
      const columns: Record<string, string[]> = {};
      for (const o of doc.outcomes) {
        // Read-only check: run inside a transaction that is rolled back. numeric kept as text so "12.50" compares exactly.
        await pg.exec("BEGIN");
        const res = await pg.query(o.sql, [], { rowMode: "array", parsers: { 1700: (v: string) => v } });
        await pg.exec("ROLLBACK");
        expect(res.rows.map((r) => (r as unknown[]).map(String)), `${slug} ${o.id}`).toEqual(o.answer);
        columns[o.id] = res.fields.map((f) => f.name);
      }
      fresh.datasets[slug] = { columns, ...usesOf(slug) };
      const note = (await loadLabDatasetNote(labKey(slug)))!;
      fresh.meta.push(metaOf(note));
    }, 120_000);
  }

  it("stored lab.json equals a fresh run (columns, case and capstone links, hub metadata)", () => {
    fresh.meta.sort((a, b) => a.id.localeCompare(b.id));
    if (UPDATE) fs.writeFileSync(STORE_FILE, `${JSON.stringify(fresh, null, 1)}\n`);
    else expect(stored).toEqual(JSON.parse(JSON.stringify(fresh)));
  });

  for (const slug of ["customer", "ecommerce", "finance", "hr", "inventory", "logistics", "sales"]) {
    it(`${slug}: complete note with real schema, rows, verified queries and honest links`, async () => {
      const doc = docs.get(slug)!;
      const note = (await datasetProvider.load(labKey(slug)))!;
      expect(note.id).toBe(`dataset:lab-${slug}`);
      expect(note.validation.missing).toEqual([]);
      expect(note.validation.status).toBe("complete");
      const sids = note.sections.map((s) => s.id);
      expect(new Set(sids).size).toBe(sids.length);
      for (const r of LAB_REQUIRED_SECTIONS) expect(sids, r).toContain(r);
      expect(sids.filter((s) => s.startsWith("query-")).length).toBe(doc.outcomes.length);
      // ER: every table and every reference of the dataset, nothing else.
      const er = note.sections.find((s) => s.id === "relationships")!.blocks.find((b) => b.type === "er");
      expect(er?.type === "er" && er.tables.map((t) => t.name)).toEqual(doc.tables.map((t) => t.name));
      const refs = doc.tables.flatMap((t) => t.columns.filter((c) => c.ref).map((c) => `${t.name}.${c.name}->${c.ref!.table}.${c.ref!.column}`));
      expect(er?.type === "er" && er.relations.map((r) => `${r.from.table}.${r.from.column}->${r.to.table}.${r.to.column}`)).toEqual(refs);
      // Glossary: every column with its data-dictionary description.
      const g = note.sections.find((s) => s.id === "columns")!.blocks[0];
      expect(g.type === "glossary" && g.items.map((i) => [i.term, i.md])).toEqual(doc.tables.flatMap((t) => t.columns.map((c) => [`${t.name}.${c.name}`, c.description])));
      // Sample rows are the file's own first rows.
      const samples = note.sections.find((s) => s.id === "samples")!.blocks.filter((b) => b.type === "table");
      samples.forEach((b, i) => {
        if (b.type !== "table") return;
        // Sample tables show the first LAB_SAMPLE_COLS columns so they fit a phone canvas (stage 3 QA, vnotesDiagramsRegistry).
        expect(b.columns).toEqual(doc.tables[i].columns.slice(0, b.columns.length).map((c) => c.name));
        expect(b.rows).toEqual(doc.tables[i].rows.slice(0, b.rows.length).map((r) => r.slice(0, b.columns.length)));
        expect(b.totalRows).toBe(doc.tables[i].rows.length);
      });
      for (const s of note.sections) walk(s.blocks, (b) => {
        if (b.type === "table") for (const row of b.rows) expect(row.length, `${slug} ${s.id}`).toBe(b.columns.length);
        if (b.type === "flow") for (const e of b.edges) expect(b.nodes.some((x) => x.id === e.from) && b.nodes.some((x) => x.id === e.to)).toBe(true);
      });
      // Which dataset is this, and the cross-link to the practice database with the same id.
      const text = JSON.stringify(note.sections);
      expect(text).toContain(`/datasets/${slug}`);
      const back = note.related.find((r) => r.href === `/visual-notes/dataset/${slug}`);
      expect(!!back).toBe(PRACTICE.has(slug));
      // Case studies and capstone links exist as routes' content.
      for (const r of note.related.filter((x) => x.href.startsWith("/lab/cases/"))) expect(fs.existsSync(path.join(ROOT, `src/site/content/cases/${r.href.split("/").pop()}.json`))).toBe(true);
      for (const r of note.related.filter((x) => x.href.startsWith("/projects-lab/"))) expect(fs.existsSync(path.join(ROOT, `src/site/content/projects/${r.href.split("/").pop()}.md`))).toBe(true);
      expect(note.related.some((r) => r.href.startsWith("/lab/cases/"))).toBe(true);
      // Case-study reference SQL never appears in a note (case solutions open only at stage 4 of the case page), unless the
      // dataset itself documents the same SQL as a public outcome (shown on /datasets/<slug> too).
      const caseDir = path.join(ROOT, "src/site/content/cases");
      for (const f of fs.readdirSync(caseDir).filter((x) => x.startsWith(`${slug}-`))) {
        const c = JSON.parse(fs.readFileSync(path.join(caseDir, f), "utf8")) as { tasks: { reference: string }[] };
        const outcomeSql = new Set(doc.outcomes.map((o) => o.sql.replace(/\s+/g, " ").trim()));
        for (const t of c.tasks) if (!outcomeSql.has(t.reference.replace(/\s+/g, " ").trim())) expect(text.includes(JSON.stringify(t.reference).slice(1, 60)), t.reference.slice(0, 40)).toBe(false);
      }
    });
  }

  it("practice notes with a lab namesake say so and link to the lab note", async () => {
    for (const id of SLUGS.filter((s) => PRACTICE.has(s))) {
      const note = (await datasetProvider.load(id))! as VisualNote;
      expect(note.related.some((r) => r.href === `/visual-notes/dataset/lab-${id}`), id).toBe(true);
      expect(JSON.stringify(note.sections[0])).toContain(`/visual-notes/dataset/lab-${id}`);
    }
  });

  it("the provider lists all seven lab notes, and unknown lab keys return null", async () => {
    const list = await datasetProvider.list();
    expect(list.filter((m) => m.id.startsWith("dataset:lab-")).map((m) => m.id).sort()).toEqual(SLUGS.map((s) => `dataset:lab-${s}`));
    expect(await datasetProvider.load("lab-nope")).toBeNull();
  });

  it("pure builder without generated data is partial and says why", () => {
    const note = buildLabDatasetNote({ doc: docs.get("sales")!, generated: null });
    expect(note.validation.status).toBe("partial");
    expect(note.validation.missing.some((m) => m.startsWith("generated data"))).toBe(true);
  });
});
