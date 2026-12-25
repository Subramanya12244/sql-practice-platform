// @vitest-environment node
// The exercise workspace's SQL adapter reports a first-keyword typo (SELEC 1) as PostgreSQL's syntax error, the same way
// lib/sqlRunner does on the practice pages, instead of "changes data / read-only". Real refusals (DELETE) are unchanged, and
// nothing reaches the backend in either case.
import { describe, expect, it } from "vitest";
import { createSqlAdapter } from "../site/workspace/adapters/sql/adapter";
import type { SqlBackend } from "../site/workspace/adapters/sql/backend";
import type { ExerciseDef, RunContext } from "../site/workspace/types";

const calls: string[] = [];
const backend = new Proxy({}, { get: (_t, name) => (...args: unknown[]) => { calls.push(`${String(name)}:${String(args[0])}`); throw new Error("the backend must not be called"); } }) as unknown as SqlBackend;
const adapter = createSqlAdapter({ backend });

const exercise: ExerciseDef = {
  id: "sql:typo", domain: "sql", source: { kind: "authored", id: "typo" }, title: "t", difficulty: "Easy", topic: "t", statement: "", objectives: [], concepts: [], starterCode: "", hints: [],
  validation: { kind: "sql-result", expectedSql: "SELECT product_id FROM products ORDER BY product_id", orderMatters: false },
};
const ctx: RunContext = { exercise };

describe("workspace SQL adapter: first-keyword typo", () => {
  it("Run reports a syntax error at the misspelt word, not a read-only refusal", async () => {
    calls.length = 0;
    const out = await adapter.run("SELEC 1", ctx);
    expect(out.status).toBe("error");
    expect(out.error?.type).toBe("SQL_ERROR");
    expect(out.error?.message).toBe('syntax error at or near "SELEC"');
    expect(out.error?.line).toBe(1);
    expect(calls).toEqual([]);
  });

  it("the line points at the statement with the typo", async () => {
    const out = await adapter.run("SELECT 1;\nFORM products", ctx);
    expect(out.error?.message).toBe('syntax error at or near "FORM"');
    expect(out.error?.line).toBe(2);
  });

  it("validation of a typo reports that the query did not run, not a safety refusal", async () => {
    const out = await adapter.run("SELEC 1", ctx);
    const v = await adapter.validate!("SELEC 1", out, ctx);
    expect(v.passed).toBe(false);
    expect(v.tests.map((t) => t.name)).toEqual(["The query runs"]);
    expect((v.feedback ?? []).some((f) => /read-only|changes? data/i.test(f.message))).toBe(false);
  });

  it("a real write is still refused as before", async () => {
    calls.length = 0;
    const out = await adapter.run("DELETE FROM products", ctx);
    expect(out.status).toBe("error");
    expect(out.error?.type).not.toBe("SQL_ERROR");
    expect(calls).toEqual([]);
  });
});
