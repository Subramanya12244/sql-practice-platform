// PY-020: "use a site dataset as CSV in the Python workspace", sampled to fit the data-file cap.
import { describe, expect, it } from "vitest";
import { tableToCsv, fetchTableCsv, datasetCsvName } from "../site/lib/pyDatasets";
import { validateWorkspaceFiles, VFS_LIMITS } from "../site/lib/virtualFs";
import type { SqlDb } from "../site/lib/sqlRunner";

const bytes = (s: string) => new TextEncoder().encode(s).length;

describe("tableToCsv", () => {
  it("writes a header, quotes fields that need it, and writes NULL as an empty field", () => {
    const r = tableToCsv(["id", "name", "note", "ok"], [[1, 'Ann "A"', "a,b", true], [2, null, "line\nbreak", false]], 10_000);
    expect(r.csv).toBe('id,name,note,ok\n1,"Ann ""A""","a,b",true\n2,,"line\nbreak",false\n');
    expect(r).toMatchObject({ rowsIncluded: 2, rowsTotal: 2, truncated: false });
  });

  it("formats dates, bigints and JSON values", () => {
    const r = tableToCsv(["d", "ts", "n", "j"], [[new Date("2024-03-05T00:00:00Z"), new Date("2024-03-05T10:30:00Z"), 12n, { a: 1 }]], 10_000);
    expect(r.csv).toBe('d,ts,n,j\n2024-03-05,2024-03-05T10:30:00.000Z,12,"{""a"":1}"\n');
  });

  it("samples the first rows that fit the byte cap and says it did", () => {
    const rows = Array.from({ length: 5000 }, (_, i) => [i, `customer-${i}`, "é".repeat(5)]);
    const cap = 20 * 1024;
    const r = tableToCsv(["id", "name", "tag"], rows, cap);
    expect(bytes(r.csv)).toBeLessThanOrEqual(cap);
    expect(r.truncated).toBe(true);
    expect(r.rowsTotal).toBe(5000);
    expect(r.rowsIncluded).toBeGreaterThan(500);
    expect(r.rowsIncluded).toBeLessThan(5000);
    // deterministic: the same rows come back, in order, starting at the first row
    expect(r.csv.split("\n")[1]).toBe("0,customer-0,ééééé");
    expect(tableToCsv(["id", "name", "tag"], rows, cap).csv).toBe(r.csv);
    // one more row would not have fit
    const one = tableToCsv(["id", "name", "tag"], rows.slice(0, r.rowsIncluded + 1), 10_000_000).csv;
    expect(bytes(one)).toBeGreaterThan(cap);
  });

  it("always keeps the header, even when no row fits", () => {
    const r = tableToCsv(["a", "b"], [["x".repeat(500), 1]], 20);
    expect(r.csv).toBe("a,b\n");
    expect(r).toMatchObject({ rowsIncluded: 0, rowsTotal: 1, truncated: true });
  });
});

describe("fetchTableCsv", () => {
  const fake = (calls: string[]): SqlDb => ({
    exec: async (sql: string) => {
      calls.push(sql);
      if (/count\(\*\)/i.test(sql)) return [{ rows: [[3]], fields: [{ name: "n" }] }];
      return [{ rows: [[1, "a"], [2, "b"], [3, "c"]], fields: [{ name: "id" }, { name: "name" }] }];
    },
  });

  it("reads one table by a validated name and reports the real row count", async () => {
    const calls: string[] = [];
    const r = await fetchTableCsv(fake(calls), "employees", 10_000);
    expect(r.csv).toBe("id,name\n1,a\n2,b\n3,c\n");
    expect(r.rowsTotal).toBe(3);
    expect(calls.some((c) => /FROM "employees"/.test(c))).toBe(true);
  });

  it("refuses a table name that is not a plain identifier (no SQL is sent)", async () => {
    const calls: string[] = [];
    await expect(fetchTableCsv(fake(calls), 'x"; DROP TABLE y; --', 1000)).rejects.toThrow(/table name/i);
    expect(calls).toEqual([]);
  });

  it("a sampled dataset file passes the workspace validation", async () => {
    const big: SqlDb = { exec: async (sql: string) => (/count\(\*\)/i.test(sql)
      ? [{ rows: [[20000]], fields: [{ name: "n" }] }]
      : [{ rows: Array.from({ length: 20000 }, (_, i) => [i, "name-".repeat(20)]), fields: [{ name: "id" }, { name: "name" }] }]) };
    const r = await fetchTableCsv(big, "orders", VFS_LIMITS.MAX_DATA_FILE_BYTES);
    expect(r.truncated).toBe(true);
    expect(() => validateWorkspaceFiles({ [datasetCsvName("hr", "orders")]: r.csv })).not.toThrow();
  });
});

describe("datasetCsvName", () => {
  it("makes a valid workspace file name", () => {
    expect(datasetCsvName("hr", "employees")).toBe("hr_employees.csv");
    expect(datasetCsvName("northwind", "order_details")).toBe("northwind_order_details.csv");
  });
});
