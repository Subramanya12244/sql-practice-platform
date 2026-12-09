// @vitest-environment node
// The editor's warm-start catalog (public/data/schema.json) must name exactly what the Northwind database contains, so completion
// before PostgreSQL starts can never suggest a table, column or key that does not exist (decision S13).
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import schemaJson from "../../public/data/schema.json";
import { describeWith } from "../site/lib/datasets";
import { catalogFromSchemaTables, sameNames } from "../site/lib/sqlEditor/catalog";
import type { SqlDb } from "../site/lib/sqlRunner";
import type { SchemaTable } from "../site/types";

let pg: PGlite;
beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); }, 60_000);
afterAll(async () => { await pg.close(); });

describe("schema.json warm start equals the live Northwind catalog", () => {
  it("same tables, columns, primary keys and foreign keys", async () => {
    const live = catalogFromSchemaTables(await describeWith(pg as unknown as SqlDb), "live", "live");
    const warm = catalogFromSchemaTables(schemaJson as SchemaTable[], "static", "static");
    expect(sameNames(warm, live)).toBe(true);
    const norm = (o: Record<string, string[]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v].sort()]).sort());
    expect(norm(warm.primaryKeys ?? {})).toEqual(norm(live.primaryKeys ?? {}));
    const fks = (c: typeof live) => (c.foreignKeys ?? []).map((f) => `${f.table}.${f.columns[0]}>${f.refTable}.${f.refColumns[0]}`).sort();
    expect(fks(warm)).toEqual(fks(live));
  });
});
