/**
 * The schema the editor may suggest from, in B's `SchemaCatalog` shape (lib/sqlviz/types.ts §1).
 *
 * Two real sources only (A_AUDIT "Schema metadata"):
 * - the live catalog of the running PGlite database (`getSchemas` + `getKeys`, or `describeWith`): the authority for every dataset;
 * - `public/data/schema.json`, a warm start for Northwind before the database has started. A unit test pins it to the catalog of
 *   `northwind.sql` (src/test/sqlEditorCatalog.test.ts), so the warm start can never suggest a name the database does not have.
 */
import type { SchemaCatalog } from "../sqlviz/types";
import type { TableSchema } from "../../../types";
import type { SchemaTable } from "../../types";

export interface EditorCatalog extends SchemaCatalog {
  /** Primary-key columns per table (hover only). */
  primaryKeys?: Record<string, string[]>;
  /** Where the names came from: "static" = schema.json warm start, "live" = the running database. */
  source: "static" | "live";
}

export interface CatalogKeys {
  pk: Record<string, string[]>;
  fk: { table: string; column: string; refTable: string; refColumn: string }[];
}

/** Live catalog from `getSchemas` (+ optional `getKeys`). */
export function catalogFromTableSchemas(tables: TableSchema[], keys: CatalogKeys | null, version: string): EditorCatalog {
  return {
    version,
    source: "live",
    tables: tables.map((t) => ({ name: t.table_name, columns: t.columns.map((c) => ({ name: c.name, type: c.data_type ?? null, nullable: c.is_nullable })) })),
    foreignKeys: keys ? keys.fk.map((f) => ({ table: f.table, columns: [f.column], refTable: f.refTable, refColumns: [f.refColumn] })) : [],
    primaryKeys: keys?.pk ?? {},
  };
}

/** From `SchemaTable[]` (schema.json, or `describeWith` on the live database). */
export function catalogFromSchemaTables(tables: SchemaTable[], version: string, source: EditorCatalog["source"]): EditorCatalog {
  const primaryKeys: Record<string, string[]> = {};
  const foreignKeys: NonNullable<SchemaCatalog["foreignKeys"]> = [];
  for (const t of tables) {
    for (const c of t.columns) {
      if (c.pk) (primaryKeys[t.name] ??= []).push(c.name);
      if (c.fk) foreignKeys.push({ table: t.name, columns: [c.name], refTable: c.fk.table, refColumns: [c.fk.column] });
    }
  }
  return {
    version,
    source,
    tables: tables.map((t) => ({ name: t.name, columns: t.columns.map((c) => ({ name: c.name, type: c.type ?? null, nullable: !c.notNull })) })),
    foreignKeys,
    primaryKeys,
  };
}

/** Same tables and columns, ignoring order and types: used to decide whether the warm start can be replaced silently. */
export function sameNames(a: SchemaCatalog, b: SchemaCatalog): boolean {
  const key = (c: SchemaCatalog) => c.tables.map((t) => `${t.name}(${t.columns.map((x) => x.name).sort().join(",")})`).sort().join(";");
  return key(a) === key(b);
}
