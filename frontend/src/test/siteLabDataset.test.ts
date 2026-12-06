// @vitest-environment node
// Phase 6: every canonical dataset (stage 0 spike, parameterised in stage 1 over the generators). For each dataset: the snapshot
// equals its seeded generator; DDL and rows load on PGlite; row counts and checksums are identical on PGlite (col::text), in JS
// (canonical rows) and in Python (csv module over toCsv), so the two runtimes cannot drift; outcomes reproduce; related refs exist.
// Python part runs when a Python 3 interpreter is available (DAILY_PYTHON or python3).
// A generator is `src/site/lib/lab/datasets/generate/<slug>.ts` exporting `generate(): DatasetDoc`; its snapshot is
// `src/site/content/datasets/<slug>/dataset.json`. Regenerate with DATASET_WRITE=1 (optionally DATASET_ONLY=<slug>).
import { PGlite } from "@electric-sql/pglite";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DATASET_GZIP_BUDGET_BYTES, LAB_REF, type DatasetDoc } from "../site/lib/lab/contract";
import { canonSelect, checksumOfText, datasetSlugs, ddlOf, fingerprint, loadDataset, toCsv, toSql } from "../site/lib/lab/datasets/loader";

const generators = import.meta.glob("../site/lib/lab/datasets/generate/*.ts", { eager: true }) as Record<string, { generate?: () => DatasetDoc }>;
const GEN = Object.entries(generators)
  .filter(([, m]) => typeof m.generate === "function")
  .map(([k, m]) => ({ slug: path.basename(k, ".ts"), generate: m.generate! }))
  .sort((a, b) => a.slug.localeCompare(b.slug));

const ROOT = path.resolve(__dirname, "..");
const sqlNumbers = new Set((JSON.parse(readFileSync(path.join(ROOT, "../public/data/index.json"), "utf8")) as { number: number }[]).map((q) => q.number));
const pySlugs = new Set(
  readdirSync(path.join(ROOT, "site/content/python"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => /^slug:\s*(\S+)/m.exec(readFileSync(path.join(ROOT, "site/content/python", f), "utf8"))?.[1])
    .filter(Boolean) as string[],
);

it("every generator has a snapshot and every snapshot has a generator", () => {
  expect(GEN.map((g) => g.slug)).toEqual(datasetSlugs());
});

for (const { slug, generate } of GEN) {
const FILE = path.join(ROOT, `site/content/datasets/${slug}/dataset.json`);
const generated = generate();
if (process.env.DATASET_WRITE === "1" && (!process.env.DATASET_ONLY || process.env.DATASET_ONLY === slug)) {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, `${JSON.stringify(generated)}\n`);
}
const raw = existsSync(FILE) ? readFileSync(FILE, "utf8") : "null";
const doc = JSON.parse(raw) as DatasetDoc;

describe(`${slug} dataset: canonical document`, () => {
  it("the committed snapshot equals the seeded generator", () => {
    expect(doc).toEqual(generated);
  });

  it("is listed and lazily loadable through the loader", async () => {
    expect(doc?.id).toBe(slug);
    expect(datasetSlugs()).toContain(slug);
    expect(await loadDataset(slug)).toEqual(doc);
  });

  it("is original, documented, and within the per-dataset budget", () => {
    expect(doc.licence.kind).toBe("original");
    expect(doc.objectives.length).toBeGreaterThan(0);
    expect(doc.context.length).toBeGreaterThan(40);
    const gz = gzipSync(raw).length;
    console.info(`[dataset] ${slug} dataset.json raw=${raw.length} B gzip=${gz} B; rows=${JSON.stringify(Object.fromEntries(fingerprint(doc).map((f) => [f.table, f.rows])))}`);
    expect(gz).toBeLessThan(DATASET_GZIP_BUDGET_BYTES);
  });

  it("dictionary describes exactly the schema columns, DDL and sample are derived, no empty text cells", () => {
    expect(doc.ddl).toBe(ddlOf(doc.tables));
    for (const t of doc.tables) {
      expect(t.columns.every((c) => c.description.length > 0)).toBe(true);
      expect(doc.sample[t.name]).toEqual(t.rows.slice(0, doc.sample[t.name].length));
      for (const r of t.rows) {
        expect(r.length).toBe(t.columns.length);
        r.forEach((v, j) => {
          if (t.columns[j].type === "text") expect(v).not.toBe("");
          if (!t.columns[j].nullable) expect(v).not.toBeNull();
        });
      }
    }
  });

  it("no text cell could be read as a spreadsheet formula when the CSV download is opened (= + @ tab CR, or - not followed by a digit)", () => {
    // The download is the canonical data, unmodified (the Python copy must match it byte for byte), so the data itself must be safe.
    for (const t of doc.tables)
      t.columns.forEach((c, j) => {
        if (c.type !== "text") return;
        for (const r of t.rows) {
          const v = r[j];
          if (typeof v === "string") expect(/^[=+@\t\r]|^-(?!\d)/.test(v), `${t.name}.${c.name}: ${v}`).toBe(false);
        }
      });
  });

  it("has at least one documented outcome and every related ref exists", () => {
    expect(doc.outcomes.length).toBeGreaterThan(0);
    for (const ref of doc.related) {
      if (ref.startsWith("sql:")) expect(sqlNumbers.has(Number(ref.slice(4))), ref).toBe(true);
      else if (ref.startsWith("py:")) expect(pySlugs.has(ref.slice(3)), ref).toBe(true);
      else expect(LAB_REF.test(ref), ref).toBe(true);
    }
  });
});

describe(`${slug} dataset: PGlite and Python parity`, () => {
  let pg: PGlite;
  let loadMs = 0;
  let sqlBytes = 0;
  beforeAll(async () => {
    const t0 = performance.now();
    const sql = toSql(doc);
    sqlBytes = sql.length;
    const t1 = performance.now();
    pg = new PGlite();
    await pg.waitReady;
    const t2 = performance.now();
    await pg.exec(sql);
    loadMs = performance.now() - t2;
    console.info(`[dataset] ${slug} toSql=${(t1 - t0).toFixed(1)} ms (${sqlBytes} B, gzip ${gzipSync(sql).length} B); PGlite boot=${(t2 - t1).toFixed(0)} ms; DDL+INSERT exec=${loadMs.toFixed(1)} ms (node)`);
  }, 60_000);
  afterAll(async () => pg?.close(), 60_000);

  it("row counts and checksums on PGlite equal the canonical fingerprint", async () => {
    const expected = fingerprint(doc);
    for (const t of doc.tables) {
      const [res] = await pg.exec(canonSelect(t), { rowMode: "array" });
      const rows = (res.rows as (string | null)[][]).map((r) => r.map((v) => (v === null ? "\\N" : v)));
      const fp = expected.find((f) => f.table === t.name)!;
      expect({ table: t.name, rows: rows.length, checksum: checksumOfText(rows) }).toEqual(fp);
    }
  });

  it("documented outcomes reproduce on PGlite", async () => {
    for (const o of doc.outcomes) {
      // numeric (oid 1700) kept as PostgreSQL text so "12.50" compares exactly.
      const res = await pg.query(o.sql, [], { rowMode: "array", parsers: { 1700: (v: string) => v } });
      expect(res.rows.map((r) => (r as unknown[]).map(String))).toEqual(o.answer);
    }
  });

  const venv = process.env.DAILY_PYTHON;
  const PY = venv ?? "python3";
  const hasPy = spawnSync(PY, ["--version"]).status === 0;
  it.skipIf(!hasPy)("Python reads the same rows from toCsv (row counts and checksums identical)", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "dfds-"));
    const spec = doc.tables.map((t) => {
      const file = path.join(dir, `${slug}_${t.name}.csv`);
      writeFileSync(file, toCsv(doc, t.name));
      return { table: t.name, file, types: t.columns.map((c) => c.type) };
    });
    writeFileSync(path.join(dir, "spec.json"), JSON.stringify(spec));
    const script = `import csv, json, sys
from decimal import Decimal
def canon(v, t):
    if v == "": return "\\\\N"
    if t == "int": return str(int(v))
    if t == "money": return f"{Decimal(v):.2f}"
    return v
def fnv(s):
    h = 0x811c9dc5
    for b in s.encode("utf-8"):
        h ^= b; h = (h * 0x01000193) & 0xffffffff
    return format(h, "08x")
out = []
for t in json.load(open(sys.argv[1])):
    with open(t["file"], newline="", encoding="utf-8") as f:
        r = csv.reader(f); next(r)
        rows = ["\\x1f".join(canon(v, ty) for v, ty in zip(row, t["types"])) for row in r]
    out.append({"table": t["table"], "rows": len(rows), "checksum": fnv("\\n".join(rows))})
print(json.dumps(out))
`;
    const p = spawnSync(PY, ["-I", "-c", script, path.join(dir, "spec.json")], { encoding: "utf8" });
    expect(p.stderr).toBe("");
    expect(JSON.parse(p.stdout)).toEqual(fingerprint(doc));
  });
});
}
