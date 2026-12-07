// @vitest-environment node
/**
 * Dataset Visual Notes (Agent B): schema extraction, authored content and every shown row/number, verified on the real data
 * in PGlite. Regenerate the stored results after changing content: `VN_UPDATE=1 npx vitest run src/test/vnotesDatasets`.
 */
import fs from "node:fs";
import path from "node:path";
import { PGlite, types } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import datasetIndex from "../../public/data/datasets/index.json";
import schemaJson from "../../public/data/schema.json";
import { describeWith } from "../site/lib/datasets";
import { runRaw, type SqlDb } from "../site/lib/sqlRunner";
import { setJsonFetcher } from "../site/lib/data";
import { erProblems, fromSchemaJson, parseDdl, relationsOf, subsetEr, type SchemaJsonTable } from "../site/lib/vnotes/datasets/schema";
import { buildDatasetNote, REQUIRED_QUERY_KINDS } from "../site/lib/vnotes/datasets/build";
import { sampleSql, toCell } from "../site/lib/vnotes/datasets/sql";
import type { DatasetContent, DatasetGenerated, DatasetIndexEntry, GeneratedResult } from "../site/lib/vnotes/datasets/types";
import { AUTHORED_DATASETS } from "../site/content/vnotes/datasets";
import { configureDatasetNotes, datasetProvider } from "../site/lib/vnotes/providers/datasets";
import { buildDatasetEntry, datasetEntries, DEFAULT_DATASET_DEPS } from "../site/lib/vnotes/datasets/load";
import storedDatasetMeta from "../site/content/vnotes/datasets/generated/dataset-meta.json";
import { metaOf } from "../site/lib/vnotes/types";
import type { Cell, ErTable, NoteBlock, VisualNote } from "../site/lib/vnotes/types";

const ROOT = path.resolve(__dirname, "../..");
const UPDATE = process.env.VN_UPDATE === "1";
const GEN_DIR = path.join(ROOT, "src/site/content/vnotes/datasets/generated");
const BUILTIN = ["northwind", ...(datasetIndex as DatasetIndexEntry[]).map((d) => d.id)];
const sqlFile = (id: string) => fs.readFileSync(path.join(ROOT, "public/data", id === "northwind" ? "northwind.sql" : `datasets/${id}.sql`), "utf8");

const dbs = new Map<string, Promise<PGlite>>();
function db(id: string): Promise<PGlite> {
  let h = dbs.get(id);
  if (!h) {
    h = (async () => {
      // TIMESTAMP comes back as the literal text in the data file. PGlite's default parser builds a JS Date using the host's
      // time zone, so the same row read "15:28:12" in IST and "09:58:12" in UTC (CI). A timestamp at midnight shows as the date only.
      const pg = new PGlite({
        parsers: {
          [types.TIMESTAMP]: (s: string) => (s.endsWith(" 00:00:00") ? s.slice(0, 10) : s),
          [types.DATE]: (s: string) => s,
        },
      });
      await pg.exec(sqlFile(id));
      return pg;
    })();
    dbs.set(id, h);
  }
  return h;
}
afterAll(async () => {
  for (const p of dbs.values()) await (await p).close();
});

/** Run read-only SQL the way the app does (inside a rolled-back transaction) and normalise cells. */
async function run(id: string, sql: string): Promise<{ columns: string[]; rows: Cell[][] }> {
  const pg = await db(id);
  const r = await runRaw(pg as unknown as SqlDb, sql);
  return { columns: r.columns, rows: r.rows.map((row) => row.map(toCell)) };
}

const tablesOf = (id: string, gen?: DatasetGenerated): ErTable[] => (id === "northwind" ? fromSchemaJson(schemaJson as SchemaJsonTable[]) : gen?.schema ?? parseDdl(sqlFile(id)));
const typeNorm = (t: string) =>
  t.toLowerCase().replace(/^character varying/, "varchar").replace(/^character\(/, "char(").replace(/^timestamp without time zone/, "timestamp").replace(/\(.*\)$/, "");

describe("schema extraction", () => {
  for (const id of BUILTIN) {
    it(`${id}: ER schema matches the live PGlite catalog (tables, columns, PK, FK, NOT NULL, types)`, async () => {
      const ours = id === "northwind" ? fromSchemaJson(schemaJson as SchemaJsonTable[]) : parseDdl(sqlFile(id));
      const live = await describeWith((await db(id)) as unknown as SqlDb);
      expect(ours.map((t) => t.name).sort()).toEqual(live.map((t) => t.name).sort());
      for (const t of ours) {
        const lt = live.find((x) => x.name === t.name)!;
        expect(t.columns.map((c) => c.name), t.name).toEqual(lt.columns.map((c) => c.name));
        for (const c of t.columns) {
          const lc = lt.columns.find((x) => x.name === c.name)!;
          const where = `${t.name}.${c.name}`;
          expect(!!c.pk, `${where} pk`).toBe(!!lc.pk);
          expect(c.fk ?? null, `${where} fk`).toEqual(lc.fk ?? null);
          expect(!!c.notNull, `${where} notNull`).toBe(!!lc.notNull);
          if (id !== "northwind") expect(typeNorm(c.type), `${where} type`).toBe(typeNorm(lc.type));
        }
      }
      expect(erProblems(ours, relationsOf(ours))).toEqual([]);
    }, 60_000);
  }

  it("keeps self-references (hr employees.manager_id, ecommerce/inventory categories.parent_id)", () => {
    const self = (id: string) => relationsOf(parseDdl(sqlFile(id))).filter((r) => r.from.table === r.to.table).map((r) => `${r.from.table}.${r.from.column}`);
    expect(self("hr")).toEqual(["employees.manager_id"]);
    expect(self("ecommerce")).toEqual(["categories.parent_id"]);
    expect(self("inventory")).toEqual(["categories.parent_id"]);
  });

  it("parses composite and table-level keys, quoted names and REFERENCES without a column list", () => {
    const t = parseDdl(`-- c
      CREATE TABLE a (id INTEGER PRIMARY KEY, "Name" VARCHAR(10) NOT NULL);
      CREATE TABLE IF NOT EXISTS b (
        a_id INTEGER NOT NULL REFERENCES a,
        n NUMERIC(12, 2) DEFAULT 0 CHECK (n >= 0),
        code CHAR(2),
        PRIMARY KEY (a_id, code),
        CONSTRAINT fk2 FOREIGN KEY (code) REFERENCES a (id)
      );
      INSERT INTO a VALUES (1, 'x');`);
    expect(t).toEqual([
      { name: "a", columns: [{ name: "id", type: "integer", pk: true, notNull: true }, { name: "name", type: "varchar(10)", notNull: true }] },
      { name: "b", columns: [
        { name: "a_id", type: "integer", pk: true, fk: { table: "a", column: "id" }, notNull: true },
        { name: "n", type: "numeric(12, 2)" },
        { name: "code", type: "char(2)", pk: true, fk: { table: "a", column: "id" }, notNull: true },
      ] },
    ]);
  });
});

// ── Authored datasets: compute what the note shows, compare with the stored generated data ──────────────────────────

const SCHEMA_TABLES = new Set((schemaJson as SchemaJsonTable[]).map((t) => t.name));
function questionsByTable(): DatasetGenerated["questionsByTable"] {
  const dir = path.join(ROOT, "public/data/q");
  const out: Record<string, { slug: string; title: string; number: number }[]> = {};
  const qs = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as { slug: string; title: string; number: number; tables?: string[] });
  qs.sort((a, b) => a.number - b.number);
  for (const t of [...SCHEMA_TABLES].sort()) {
    out[t] = qs.filter((q) => (q.tables ?? []).includes(t)).map((q) => ({ slug: q.slug, title: q.title, number: q.number }));
  }
  return out;
}

async function compute(id: string, content: DatasetContent): Promise<DatasetGenerated> {
  const tables = id === "northwind" ? fromSchemaJson(schemaJson as SchemaJsonTable[]) : parseDdl(sqlFile(id));
  const counts: Record<string, number> = {};
  for (const t of tables) counts[t.name] = Number((await run(id, `SELECT COUNT(*) FROM ${t.name}`)).rows[0][0]);
  const samples: Record<string, GeneratedResult> = {};
  for (const s of content.samples) {
    const r = await run(id, sampleSql(s));
    samples[s.table] = { columns: r.columns, rows: r.rows, total: counts[s.table] };
  }
  const queries: Record<string, GeneratedResult> = {};
  for (const q of content.queries) {
    const r = await run(id, q.sql);
    queries[q.id] = { columns: r.columns, rows: r.rows.slice(0, q.show ?? 5), total: r.rows.length };
  }
  const gen: DatasetGenerated = { id, counts, samples, queries };
  if (id === "northwind") gen.questionsByTable = questionsByTable();
  else gen.schema = tables;
  return gen;
}

const contents = new Map<string, { content: DatasetContent; generated: DatasetGenerated }>();
beforeAll(async () => {
  for (const [id, load] of Object.entries(AUTHORED_DATASETS)) contents.set(id, await load());
});

describe("authored dataset content", () => {
  it("covers every built-in dataset", () => {
    expect(Object.keys(AUTHORED_DATASETS).sort()).toEqual([...BUILTIN].sort());
  });

  for (const id of BUILTIN) {
    describe(id, () => {
      it("stored samples, query results, counts and schema equal a fresh run on the data", async () => {
        const a = contents.get(id);
        if (!a) return; // reported by "covers every built-in dataset"
        const fresh = await compute(id, a.content);
        if (UPDATE) fs.writeFileSync(path.join(GEN_DIR, `${id}.json`), `${JSON.stringify(fresh, null, 1)}\n`);
        else expect(a.generated).toEqual(fresh);
      }, 120_000);

      it("every observation and quoted number matches its query", async () => {
        const a = contents.get(id);
        if (!a) return;
        for (const f of [...a.content.observations, ...a.content.verify]) {
          expect((await run(id, f.sql)).rows, f.md).toEqual(f.expect);
        }
      }, 60_000);

      it("references only real tables, columns, concept guides, and well-formed queries and flows", () => {
        const a = contents.get(id);
        if (!a) return;
        const c = a.content;
        const tables = tablesOf(id, a.generated);
        const names = tables.map((t) => t.name);
        const has = (t: string, col: string) => tables.some((x) => x.name === t && x.columns.some((y) => y.name === col));
        expect(Object.keys(c.tables).sort()).toEqual([...names].sort());
        expect(c.groups.flatMap((g) => g.tables).sort()).toEqual([...names].sort());
        for (const g of c.glossary) expect(has(g.table, g.column), `${g.table}.${g.column}`).toBe(true);
        for (const s of c.samples) for (const col of s.columns) expect(has(s.table, col), `${s.table}.${col}`).toBe(true);
        for (const p of c.keyPaths) {
          for (const t of p.tables) expect(names, p.title).toContain(t);
          const sub = subsetEr(tables, p.tables);
          // A path is connected: every table after the first has a relation to an earlier table of the path.
          p.tables.slice(1).forEach((t, i) => {
            const before = new Set(p.tables.slice(0, i + 1));
            expect(sub.relations.some((r) => (r.from.table === t && before.has(r.to.table)) || (r.to.table === t && before.has(r.from.table))), `${p.title}: ${t}`).toBe(true);
          });
          if (p.tables.length === 1) expect(sub.relations.length, p.title).toBeGreaterThan(0);
        }
        const guides = new Set(fs.readdirSync(path.join(ROOT, "src/site/content/concepts")).map((f) => f.replace(/\.md$/, "")));
        for (const k of c.concepts) if (k.guide) expect(guides.has(k.guide), k.guide).toBe(true);
        for (const k of REQUIRED_QUERY_KINDS) expect(c.queries.some((q) => q.kind === k), `${k} query`).toBe(true);
        const ids = c.queries.map((q) => q.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const q of c.queries) {
          expect(q.sql, q.id).toMatch(/^\s*(SELECT|WITH)\b/i);
          expect(q.sql, `${q.id} must have a deterministic ORDER BY`).toMatch(/ORDER BY[^)]*;?\s*$/i);
          const nodeIds = new Set(q.flow.nodes.map((n) => n.id));
          expect(nodeIds.size, q.id).toBe(q.flow.nodes.length);
          for (const e of q.flow.edges) {
            expect(nodeIds.has(e.from) && nodeIds.has(e.to), `${q.id} edge ${e.from}->${e.to}`).toBe(true);
            expect(e.from, `${q.id}: no self-loop edges`).not.toBe(e.to);
          }
          const lines = q.sql.split("\n").length;
          for (const an of q.annotations ?? []) expect(an.line >= 1 && an.line <= lines, `${q.id} annotation line ${an.line}`).toBe(true);
        }
      });

      it("example query results are not empty and sample tables have rows", () => {
        const a = contents.get(id);
        if (!a) return;
        for (const q of a.content.queries) expect(a.generated.queries[q.id]?.total, q.id).toBeGreaterThan(0);
        for (const s of a.content.samples) expect(a.generated.samples[s.table]?.rows.length, s.table).toBeGreaterThan(0);
      });
    });
  }

  it("northwind question links use only real schema tables and real question slugs", () => {
    const gen = contents.get("northwind")?.generated;
    expect(gen?.questionsByTable).toBeDefined();
    const slugs = new Set(fs.readdirSync(path.join(ROOT, "public/data/q")).map((f) => f.replace(/\.json$/, "")));
    for (const [t, qs] of Object.entries(gen!.questionsByTable!)) {
      expect(SCHEMA_TABLES.has(t)).toBe(true);
      for (const q of qs) expect(slugs.has(q.slug)).toBe(true);
    }
    for (const t of ["customers", "orders", "order_details", "products", "categories", "employees", "suppliers", "shippers"]) {
      expect(gen!.questionsByTable![t].length, t).toBeGreaterThan(0);
    }
  });
});

// ── Built notes ─────────────────────────────────────────────────────────────────────────────────────────────────────

const REQUIRED_SECTIONS = ["introduction", "overview", "context", "purpose", "tables", "columns", "keys", "relationships", "join-paths", "samples", "concepts", "questions", "use-cases", "watch-outs", "observations"];

function walk(blocks: NoteBlock[], f: (b: NoteBlock) => void) {
  for (const b of blocks) {
    f(b);
    if (b.type === "compare") { walk(b.left.blocks, f); walk(b.right.blocks, f); }
  }
}

function checkErBlocks(note: VisualNote) {
  for (const s of note.sections) {
    walk(s.blocks, (b) => {
      if (b.type !== "er") return;
      expect(erProblems(b.tables, b.relations), `${note.id} ${s.id}`).toEqual([]);
      for (const r of b.relations) expect(b.tables.some((t) => t.name === r.from.table) && b.tables.some((t) => t.name === r.to.table)).toBe(true);
    });
  }
}

describe("dataset notes via the provider", () => {
  beforeAll(() => {
    setJsonFetcher(async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, "public", p), "utf8")));
    configureDatasetNotes(null);
  });

  it("lists the six built-in datasets, all complete (lab datasets: vnotesLabDatasets.test.ts)", async () => {
    const list = (await datasetProvider.list()).filter((m) => !m.id.startsWith("dataset:lab-"));
    expect(list.map((m) => m.id).sort()).toEqual(BUILTIN.map((id) => `dataset:${id}`).sort());
    for (const m of list) {
      expect(m.href).toBe(`/visual-notes/dataset/${m.datasetId}`);
      expect(m.status, m.id).toBe("complete");
    }
  });

  for (const id of BUILTIN) {
    it(`${id}: note has every required section, honest validation, valid ER blocks`, async () => {
      const note = (await datasetProvider.load(id))!;
      expect(note.kind).toBe("dataset");
      expect(note.subject).toBe("sql");
      const sids = note.sections.map((s) => s.id);
      expect(new Set(sids).size).toBe(sids.length);
      for (const r of REQUIRED_SECTIONS) expect(sids, r).toContain(r);
      expect(sids.filter((s) => s.startsWith("query-")).length).toBeGreaterThanOrEqual(4);
      expect(note.validation.missing).toEqual([]);
      expect(note.validation.status).toBe("complete");
      expect(note.validation.checks.length).toBeGreaterThanOrEqual(5);
      checkErBlocks(note);
      for (const s of note.sections) {
        walk(s.blocks, (b) => {
          if (b.type === "flow") for (const e of b.edges) expect(b.nodes.some((n) => n.id === e.from) && b.nodes.some((n) => n.id === e.to)).toBe(true);
          if (b.type === "table") for (const row of b.rows) expect(row.length, `${id} ${s.id}`).toBe(b.columns.length);
          if (b.type === "code") expect(b.spoiler).toBeFalsy();
        });
      }
    });
  }

  it("northwind covers the owner's list and links practice questions by table", async () => {
    const note = (await datasetProvider.load("northwind"))!;
    const text = JSON.stringify(note.sections);
    for (const t of ["customers", "orders", "order_details", "products", "categories", "employees", "suppliers", "shippers"]) expect(text).toContain(t);
    const kinds = contents.get("northwind")!.content.queries.map((q) => q.kind);
    for (const k of ["join", "aggregation", "subquery", "window", "self-join"]) expect(kinds).toContain(k);
    const paths = contents.get("northwind")!.content.keyPaths.map((p) => p.tables.join(">"));
    expect(paths).toEqual(expect.arrayContaining(["orders>customers", "orders>order_details", "order_details>products>categories"]));
    const problems = note.related.filter((r) => r.kind === "problem");
    expect(problems.length).toBeGreaterThan(100);
    for (const p of problems) {
      expect(p.href).toMatch(/^\/questions\/q\d+-/);
      expect(p.id).toBe(`sql:${p.href.split("/").pop()}`);
    }
    expect(note.sections.find((s) => s.id === "practice")).toBeDefined();
  });

  it("stored hub metadata (generated/dataset-meta.json) equals metaOf(build) for every dataset", async () => {
    const fresh = [];
    for (const e of await datasetEntries(DEFAULT_DATASET_DEPS)) fresh.push(metaOf(await buildDatasetEntry(e, DEFAULT_DATASET_DEPS)));
    if (UPDATE) fs.writeFileSync(path.join(GEN_DIR, "dataset-meta.json"), `${JSON.stringify(fresh)}\n`);
    else expect(storedDatasetMeta).toEqual(JSON.parse(JSON.stringify(fresh)));
    expect((await datasetProvider.list()).filter((m) => !m.id.startsWith("dataset:lab-"))).toEqual(storedDatasetMeta);
  });

  it("unknown keys return null", async () => {
    expect(await datasetProvider.load("nope")).toBeNull();
  });
});

// ── Fallback: a dataset with only <id>.sql + an index.json entry ────────────────────────────────────────────────────

describe("fallback note for a dataset without authored content", () => {
  const DDL = `-- synthetic
    CREATE TABLE clubs (club_id INTEGER PRIMARY KEY, name VARCHAR(40) NOT NULL, parent_club_id INTEGER REFERENCES clubs(club_id));
    CREATE TABLE members (member_id INTEGER PRIMARY KEY, club_id INTEGER NOT NULL REFERENCES clubs(club_id), joined DATE);
    INSERT INTO clubs VALUES (1, 'Chess', NULL);`;
  const entry: DatasetIndexEntry = { id: "clubs", title: "Clubs", description: "Synthetic clubs and members.", tables: ["clubs", "members"], rows: 1, edgeCases: ["Club 1 has no members"] };

  afterAll(() => configureDatasetNotes(null));

  it("is listed and built from the DDL, status partial, missing listed", async () => {
    setJsonFetcher(async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, "public", p), "utf8")));
    configureDatasetNotes({ index: async () => [...(datasetIndex as DatasetIndexEntry[]), entry], sqlText: async (id) => (id === "clubs" ? DDL : Promise.reject(new Error("no"))) });
    const list = await datasetProvider.list();
    const meta = list.find((m) => m.id === "dataset:clubs")!;
    expect(meta.status).toBe("partial");
    const note = (await datasetProvider.load("clubs"))!;
    expect(note.validation.status).toBe("partial");
    for (const m of ["business/technical context", "purpose", "table descriptions", "sample records", "example queries", "SQL concepts", "observations and takeaways"]) expect(note.validation.missing).toContain(m);
    const er = note.sections.find((s) => s.id === "relationships")!.blocks.find((b) => b.type === "er");
    expect(er && er.type === "er" && er.relations.map((r) => `${r.from.table}.${r.from.column}->${r.to.table}.${r.to.column}`)).toEqual(["clubs.parent_club_id->clubs.club_id", "members.club_id->clubs.club_id"]);
    const glossary = note.sections.find((s) => s.id === "columns")!.blocks[0];
    expect(glossary.type === "glossary" && glossary.items.map((i) => i.term)).toEqual(["clubs.club_id", "clubs.name", "clubs.parent_club_id", "members.member_id", "members.club_id", "members.joined"]);
    expect(note.sections.find((s) => s.id === "watch-outs")).toBeDefined();
    expect(note.sections.find((s) => s.id === "samples")).toBeUndefined();
    expect(note.sections.some((s) => s.id.startsWith("query-"))).toBe(false);
    checkErBlocks(note);
    // Built-ins are unaffected by a missing DDL loader (their schema is precomputed).
    expect(list.find((m) => m.id === "dataset:hr")?.status).toBe("complete");
  });

  it("degrades to an introduction-only note when the DDL cannot be read", async () => {
    configureDatasetNotes({ index: async () => [entry], sqlText: async () => Promise.reject(new Error("offline")) });
    const note = (await datasetProvider.load("clubs"))!;
    expect(note.validation.status).toBe("partial");
    expect(note.validation.missing).toContain("schema (DDL not available)");
    expect(note.sections.find((s) => s.id === "relationships")).toBeUndefined();
  });

  it("pure builder: no content, no generated data", () => {
    const tables = parseDdl(DDL);
    const note = buildDatasetNote({ entry, tables, schemaSource: "synthetic" });
    expect(note.validation.status).toBe("partial");
    expect(note.id).toBe("dataset:clubs");
  });
});
