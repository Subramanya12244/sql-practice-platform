// @vitest-environment node
/** Subject Visual Notes (Agent B): built from the real catalogue; counts recomputed here independently from the files. */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setJsonFetcher } from "../site/lib/data";
import { configureSubjectNotes, subjectProvider } from "../site/lib/vnotes/providers/subjects";
import { buildSubjectNote, SUBJECT_IDS, type SubjectCatalog } from "../site/lib/vnotes/subjects/build";
import { loadSubjectCatalog } from "../site/lib/vnotes/subjects/load";
import storedSubjectMeta from "../site/lib/vnotes/subjects/subject-meta.json";
import { metaOf } from "../site/lib/vnotes/types";
import type { NoteBlock, VisualNote } from "../site/lib/vnotes/types";

const ROOT = path.resolve(__dirname, "../..");
const questions = JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/index.json"), "utf8")) as { slug: string; topic: string; topicLabel: string }[];
const PY_DIR = path.join(ROOT, "src/site/content/python");
const exercises = fs.readdirSync(PY_DIR).filter((f) => f.endsWith(".md")).map((f) => {
  const raw = fs.readFileSync(path.join(PY_DIR, f), "utf8");
  const fm = (k: string) => new RegExp(`^${k}:\\s*(.*)$`, "m").exec(raw.split("\n---")[0])?.[1].trim() ?? "";
  return { slug: f.replace(/\.md$/, ""), category: fm("category") };
});
const subjectOf = (e: { slug: string; category: string }) =>
  e.slug.startsWith("pandas-") ? "pandas" : e.slug.startsWith("numpy-") ? "numpy" : e.category === "etl" ? "data-engineering" : "python";
const conceptSlugs = new Set(fs.readdirSync(path.join(ROOT, "src/site/content/concepts")).map((f) => f.replace(/\.md$/, "")));
const noteSlugs = new Set(
  fs.readdirSync(path.join(ROOT, "src/site/content/notes")).flatMap((d) => fs.readdirSync(path.join(ROOT, "src/site/content/notes", d)).map((f) => f.replace(/\.md$/, ""))),
);
const sqlSlugs = new Set(questions.map((q) => q.slug));
const pySlugs = new Set(exercises.map((e) => e.slug));

function walk(blocks: NoteBlock[], f: (b: NoteBlock) => void) {
  for (const b of blocks) f(b);
}
const links = (n: VisualNote) => {
  const out: string[] = [];
  const re = /\]\((\/[^)\s]+)\)/g;
  for (const s of n.sections) walk(s.blocks, (b) => { for (const m of JSON.stringify(b).matchAll(re)) out.push(m[1]); });
  return [...out, ...n.related.map((r) => r.href)];
};

describe("subject notes from the real catalogue", () => {
  const notes = new Map<string, VisualNote>();
  beforeAll(async () => {
    setJsonFetcher(async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, "public", p), "utf8")));
    configureSubjectNotes(null);
    for (const s of ["sql", "python", "pandas", "numpy", "data-engineering"]) notes.set(s, (await subjectProvider.load(s))!);
  }, 60_000);

  it("lists five subjects, all complete", async () => {
    const list = await subjectProvider.list();
    expect(list.map((m) => m.id)).toEqual(["subject:sql", "subject:python", "subject:pandas", "subject:numpy", "subject:data-engineering"]);
    for (const m of list) {
      expect(m.status, m.id).toBe("complete");
      expect(m.href).toBe(`/visual-notes/subject/${m.id.split(":")[1]}`);
    }
    expect(await subjectProvider.load("nope")).toBeNull();
  });

  it("stored hub metadata (subjects/subject-meta.json) equals metaOf(build) for every subject", async () => {
    const c = await loadSubjectCatalog();
    const fresh = SUBJECT_IDS.map((sub) => metaOf(buildSubjectNote(sub, c)));
    if (process.env.VN_UPDATE === "1") fs.writeFileSync(path.join(ROOT, "src/site/lib/vnotes/subjects/subject-meta.json"), `${JSON.stringify(fresh)}\n`);
    else expect(storedSubjectMeta).toEqual(JSON.parse(JSON.stringify(fresh)));
    expect(await subjectProvider.list()).toEqual(storedSubjectMeta);
  });

  it("SQL mind map: one branch per topic with the real question count", () => {
    const n = notes.get("sql")!;
    const mm = n.sections[0].blocks[0];
    expect(mm.type).toBe("mindmap");
    const counts = new Map<string, number>();
    for (const q of questions) counts.set(q.topicLabel, (counts.get(q.topicLabel) ?? 0) + 1);
    const got = mm.type === "mindmap" ? mm.branches.map((b) => b.label) : [];
    expect(got.length).toBe(counts.size);
    for (const [label, c] of counts) expect(got).toContain(`${label} (${c})`);
    const problems = n.related.filter((r) => r.kind === "problem");
    expect(problems.length).toBe(questions.length);
    for (const p of problems) {
      expect(p.href).toBe(`/visual-notes/sql/${p.id!.slice(4)}`);
      expect(sqlSlugs.has(p.id!.slice(4))).toBe(true);
    }
  });

  it("Python-family subjects use C's subject mapping; counts match the exercise files", () => {
    const expected = new Map<string, number>();
    for (const e of exercises) expected.set(subjectOf(e), (expected.get(subjectOf(e)) ?? 0) + 1);
    expect(Object.fromEntries(expected)).toEqual({ python: 130, "data-engineering": 24, pandas: 12, numpy: 4 });
    for (const [s, c] of expected) {
      const n = notes.get(s)!;
      const probs = n.related.filter((r) => r.kind === "problem");
      expect(probs.length, s).toBe(c);
      for (const p of probs) {
        const slug = p.href.split("/").pop()!;
        expect(p.href).toBe(`/visual-notes/python/${slug}`);
        expect(p.id).toBe(`python:${slug}`);
        expect(subjectOf(exercises.find((e) => e.slug === slug)!)).toBe(s);
      }
      const table = n.sections.find((x) => x.id === "practise")!.blocks.find((b) => b.type === "table");
      const total = table && table.type === "table" ? table.rows.reduce((a, r) => a + Number(r[1]), 0) : -1;
      expect(total, s).toBe(c);
    }
  });

  it("every note has a mind map, learning order, problem links and real concept pages; no code (no solutions)", () => {
    for (const [s, n] of notes) {
      const ids = n.sections.map((x) => x.id);
      for (const id of ["overview", "practise", "concepts", "learning-order", "problems", "concept-pages"]) expect(ids, `${s} ${id}`).toContain(id);
      expect(n.validation.missing, s).toEqual([]);
      for (const sec of n.sections) walk(sec.blocks, (b) => expect(b.type, s).not.toBe("code"));
      for (const href of links(n)) {
        const [, a, b, c] = href.split("/");
        if (a === "concepts") expect(conceptSlugs.has(b), href).toBe(true);
        else if (a === "notes") expect(noteSlugs.has(b), href).toBe(true);
        else if (a === "visual-notes" && b === "sql") expect(sqlSlugs.has(c), href).toBe(true);
        else if (a === "visual-notes" && b === "python") expect(pySlugs.has(c), href).toBe(true);
      }
      expect(n.related.some((r) => r.kind === "concept"), s).toBe(true);
    }
  });

  it("pure builder reports missing parts honestly on an empty catalogue", () => {
    const empty: SubjectCatalog = { questions: [], topics: [], exercises: [], guides: [], notes: [], paths: [], stages: {}, categories: [], skills: {}, noteCategoryLabels: {} };
    const n = buildSubjectNote("numpy", empty);
    expect(n.validation.status).toBe("partial");
    expect(n.validation.missing).toEqual(expect.arrayContaining(["overview mind map (no topics found)", "learning order", "problem note links", "concept page links"]));
  });
});
