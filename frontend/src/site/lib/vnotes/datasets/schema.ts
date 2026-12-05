/**
 * Dataset schemas as Visual Notes ER data (Agent B). Pure: no fetch, no DOM.
 *
 * - Northwind: `public/data/schema.json` (SchemaTable[]) → `fromSchemaJson`.
 * - Every other built-in dataset: the DDL at the top of `public/data/datasets/<id>.sql` → `parseDdl`.
 *   Reads CREATE TABLE statements only (column name, type, inline PRIMARY KEY / NOT NULL / REFERENCES, and table-level
 *   PRIMARY KEY (...) / FOREIGN KEY (...) REFERENCES ...). INSERTs and CHECK constraints are skipped. Nothing is invented:
 *   a column exists in the result only if it is declared in the DDL.
 */
import type { ErColumn, ErRelation, ErTable } from "../types";

/** The shape of `public/data/schema.json` (same as `SchemaTable` in src/types.ts). */
export interface SchemaJsonTable {
  name: string;
  columns: { name: string; type: string; pk?: boolean; notNull?: boolean; fk?: { table: string; column: string } | null }[];
}

export function fromSchemaJson(schema: SchemaJsonTable[]): ErTable[] {
  return schema.map((t) => ({
    name: t.name,
    columns: t.columns.map((c) => col(c.name, c.type, !!c.pk, !!c.notNull || !!c.pk, c.fk ?? null)),
  }));
}

function col(name: string, type: string, pk: boolean, notNull: boolean, fk: ErColumn["fk"]): ErColumn {
  const c: ErColumn = { name, type };
  if (pk) c.pk = true;
  if (fk) c.fk = { table: fk.table, column: fk.column };
  if (notNull) c.notNull = true;
  return c;
}

/** Split on commas that are not inside parentheses or quotes. */
function splitTopLevel(body: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = false;
  let cur = "";
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quote) {
      cur += ch;
      if (ch === "'") quote = false;
      continue;
    }
    if (ch === "'") quote = true;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const ident = (s: string) => s.trim().replace(/^"|"$/g, "").toLowerCase();
const identList = (s: string) => s.split(",").map(ident).filter(Boolean);

/** Remove `-- comments` and string literals that could contain keywords, keeping positions irrelevant. */
function stripSqlComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, "");
}

/**
 * Parse every `CREATE TABLE name ( ... );` of a PostgreSQL DDL script.
 * Type keeps the declared spelling in lower case, e.g. `varchar(60)`, `numeric(12,2)`, `integer`, `char(1)`.
 */
export function parseDdl(sql: string): ErTable[] {
  const src = stripSqlComments(sql);
  const tables: ErTable[] = [];
  const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?("?[\w.]+"?)\s*\(/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    // Find the matching close paren of the column list.
    let depth = 1;
    let i = re.lastIndex;
    let quote = false;
    for (; i < src.length && depth > 0; i++) {
      const ch = src[i];
      if (quote) { if (ch === "'") quote = false; continue; }
      if (ch === "'") quote = true;
      else if (ch === "(") depth++;
      else if (ch === ")") depth--;
    }
    const body = src.slice(re.lastIndex, i - 1);
    re.lastIndex = i;
    const name = ident(m[1].split(".").pop()!);
    const columns: ErColumn[] = [];
    const tablePk: string[] = [];
    const tableFk: { cols: string[]; table: string; refCols: string[] }[] = [];
    for (const part of splitTopLevel(body)) {
      const pk = /^(?:constraint\s+\S+\s+)?primary\s+key\s*\(([^)]*)\)/i.exec(part);
      if (pk) { tablePk.push(...identList(pk[1])); continue; }
      const fk = /^(?:constraint\s+\S+\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+("?[\w.]+"?)\s*(?:\(([^)]*)\))?/i.exec(part);
      if (fk) { tableFk.push({ cols: identList(fk[1]), table: ident(fk[2].split(".").pop()!), refCols: fk[3] ? identList(fk[3]) : [] }); continue; }
      if (/^(?:constraint\s+\S+\s+)?(check|unique|exclude)\b/i.test(part)) continue;
      const cm = /^("?\w+"?)\s+(.+)$/s.exec(part);
      if (!cm) continue;
      const colName = ident(cm[1]);
      const rest = cm[2];
      // Type: everything up to the first constraint keyword.
      const typeMatch = /^(.*?)(?=\s+(?:not\s+null|null|primary\s+key|references|default|check|unique|constraint|generated|collate)\b|$)/is.exec(rest);
      const type = (typeMatch ? typeMatch[1] : rest).trim().replace(/\s+/g, " ").toLowerCase();
      const isPk = /\bprimary\s+key\b/i.test(rest);
      const notNull = /\bnot\s+null\b/i.test(rest) || isPk;
      const ref = /\breferences\s+("?[\w.]+"?)\s*(?:\(\s*("?\w+"?)\s*\))?/i.exec(rest);
      const fkRef = ref ? { table: ident(ref[1].split(".").pop()!), column: ref[2] ? ident(ref[2]) : "" } : null;
      columns.push(col(colName, type, isPk, notNull, fkRef));
    }
    for (const c of columns) if (tablePk.includes(c.name)) { c.pk = true; c.notNull = true; }
    for (const f of tableFk) {
      f.cols.forEach((cn, k) => {
        const c = columns.find((x) => x.name === cn);
        if (c) c.fk = { table: f.table, column: f.refCols[k] ?? "" };
      });
    }
    tables.push({ name, columns });
  }
  // `REFERENCES t` without a column list points at t's primary key.
  for (const t of tables) {
    for (const c of t.columns) {
      if (c.fk && !c.fk.column) {
        const target = tables.find((x) => x.name === c.fk!.table);
        const pkCols = target?.columns.filter((x) => x.pk) ?? [];
        if (pkCols.length === 1) c.fk = { table: c.fk.table, column: pkCols[0].name };
        else c.fk = null;
      }
    }
  }
  // Re-normalise property order so snapshots compare equal regardless of how keys were set.
  return tables.map((t) => ({ name: t.name, columns: t.columns.map((c) => col(c.name, c.type, !!c.pk, !!c.notNull, c.fk ?? null)) }));
}

/** One relation per foreign-key column (self-references included, e.g. employees.manager_id → employees.employee_id). */
export function relationsOf(tables: ErTable[]): ErRelation[] {
  const rels: ErRelation[] = [];
  for (const t of tables) {
    for (const c of t.columns) {
      if (c.fk) rels.push({ from: { table: t.name, column: c.name }, to: { table: c.fk.table, column: c.fk.column }, label: c.name });
    }
  }
  return rels;
}

/** Tables (in the given order) plus only the relations between them. */
export function subsetEr(tables: ErTable[], names: string[]): { tables: ErTable[]; relations: ErRelation[] } {
  const keep = names.map((n) => tables.find((t) => t.name === n)).filter((t): t is ErTable => !!t);
  const set = new Set(keep.map((t) => t.name));
  return { tables: keep, relations: relationsOf(keep).filter((r) => set.has(r.to.table)) };
}

/** Every relation points at a table and column that exist; every FK column exists in its table. Returns problems found. */
export function erProblems(tables: ErTable[], relations: ErRelation[]): string[] {
  const has = (t: string, c: string) => tables.some((x) => x.name === t && x.columns.some((y) => y.name === c));
  const problems: string[] = [];
  for (const r of relations) {
    if (!has(r.from.table, r.from.column)) problems.push(`missing ${r.from.table}.${r.from.column}`);
    if (!has(r.to.table, r.to.column)) problems.push(`missing ${r.to.table}.${r.to.column}`);
  }
  return problems;
}

export const pkColumns = (t: ErTable) => t.columns.filter((c) => c.pk).map((c) => c.name);
