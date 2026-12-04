/**
 * The one Phase 6 dataset loader (contract: lib/lab/contract.ts, docs/roadmap/PHASE6_CONTRACT.md).
 * Canonical source: src/site/content/datasets/<slug>/dataset.json. PGlite receives toSql(doc) through the existing
 * pglite.worker (registerDataset({ id, sql })); Python receives toCsv(doc, table) in its virtual FS. Both are produced
 * here from the same rows, and fingerprint() gives the row counts and checksums the parity tests compare.
 */
import type { Cell, ColumnType, DatasetDoc, DatasetFingerprint, DatasetLoader, DatasetTable } from "../contract";
import { CANONICAL_RULES, SQL_TYPE } from "../contract";

const files = import.meta.glob("../../../content/datasets/*/dataset.json", { import: "default" }) as Record<string, () => Promise<DatasetDoc>>;

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (s: string) => {
  if (!IDENT.test(s)) throw new Error(`"${s}" is not a valid identifier.`);
  return s;
};

export const datasetSlugs = (): string[] =>
  Object.keys(files)
    .map((k) => k.split("/").slice(-2, -1)[0])
    .sort();

export async function loadDataset(slug: string): Promise<DatasetDoc> {
  const f = files[`../../../content/datasets/${slug}/dataset.json`];
  if (!f) throw new Error(`Unknown dataset "${slug}"`);
  return f();
}

/** Schema DDL in table order (parents first). */
export function ddlOf(tables: DatasetTable[]): string {
  return tables
    .map((t) => {
      const cols = t.columns.map((c) => {
        let s = `  ${ident(c.name)} ${SQL_TYPE[c.type]}`;
        if (c.pk) s += " PRIMARY KEY";
        else if (!c.nullable) s += " NOT NULL";
        if (c.ref) s += ` REFERENCES ${ident(c.ref.table)} (${ident(c.ref.column)})`;
        return s;
      });
      return `CREATE TABLE ${ident(t.name)} (\n${cols.join(",\n")}\n);`;
    })
    .join("\n");
}

function sqlLiteral(v: Cell, type: ColumnType): string {
  if (v === null) return "NULL";
  if (type === "int") {
    const n = Number(v);
    if (!Number.isInteger(n)) throw new Error(`Not an integer: ${v}`);
    return String(n);
  }
  return `'${String(v).replace(/'/g, "''")}'`;
}

/** DDL plus one multi-row INSERT per table (chunked), ready for PGlite exec. */
export function toSql(doc: DatasetDoc): string {
  const out = [doc.ddl];
  for (const t of doc.tables) {
    for (let i = 0; i < t.rows.length; i += 500) {
      const chunk = t.rows.slice(i, i + 500).map((r) => `(${r.map((v, j) => sqlLiteral(v, t.columns[j].type)).join(",")})`);
      out.push(`INSERT INTO ${ident(t.name)} VALUES\n${chunk.join(",\n")};`);
    }
  }
  return out.join("\n");
}

/** Canonical text of a cell (CANONICAL_RULES). */
export function canonCell(v: Cell, type: ColumnType): string {
  if (v === null || v === undefined) return CANONICAL_RULES.nullToken;
  if (type === "int") return String(Number(v));
  if (type === "money") return Number(v).toFixed(2);
  return String(v);
}

function fnv1a32(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Checksum of rows already in canonical text form, ordered by primary key. */
export function checksumOfText(rows: string[][]): string {
  return fnv1a32(rows.map((r) => r.join(CANONICAL_RULES.cellSep)).join(CANONICAL_RULES.rowSep));
}

export function canonRows(t: DatasetTable): string[][] {
  return t.rows.map((r) => r.map((v, j) => canonCell(v, t.columns[j].type)));
}

export function fingerprint(doc: DatasetDoc): DatasetFingerprint[] {
  return doc.tables.map((t) => ({ table: t.name, rows: t.rows.length, checksum: checksumOfText(canonRows(t)) }));
}

/** SQL that returns a table's rows as canonical text from PGlite, ordered by primary key (for parity checks). */
export function canonSelect(t: DatasetTable): string {
  // Order by the typed table column (qualified), not the text output column of the same name.
  const pk = t.columns.filter((c) => c.pk).map((c) => `t.${ident(c.name)}`);
  const cols = t.columns.map((c) => `t.${ident(c.name)}::text AS ${ident(c.name)}`);
  return `SELECT ${cols.join(", ")} FROM ${ident(t.name)} t ORDER BY ${pk.length ? pk.join(", ") : "1"}`;
}

function csvCell(s: string): string {
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(doc: DatasetDoc, table: string): string {
  const t = doc.tables.find((x) => x.name === table);
  if (!t) throw new Error(`Dataset "${doc.id}" has no table "${table}"`);
  const lines = [t.columns.map((c) => csvCell(c.name)).join(",")];
  for (const r of t.rows) lines.push(r.map((v, j) => (v === null ? "" : csvCell(canonCell(v, t.columns[j].type)))).join(","));
  return `${lines.join("\n")}\n`;
}

/** PGlite dataset id for the existing browserDb registry. */
export const pgDatasetId = (slug: string) => `ds-${slug}`;

/** Register a lab dataset with the existing PGlite runner (browser). Lazy import keeps browserDb out of this chunk's static graph. */
export async function registerWithPglite(doc: DatasetDoc): Promise<string> {
  const { registerDataset } = await import("../../browserDb");
  const id = pgDatasetId(doc.id);
  registerDataset({ id, sql: toSql(doc) });
  return id;
}

export const datasetLoader: DatasetLoader = { load: loadDataset, toSql, toCsv, fingerprint };
