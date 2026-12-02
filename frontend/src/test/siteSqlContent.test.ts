// @vitest-environment node
// Phase 3, SQL-005 and SQL-011 (in-repo part): lesson and cheat-sheet examples must return rows on the reduced browser
// database, and every SQL question carries one of the three difficulty labels the filters and readiness count.
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import northwind from "../../public/data/northwind.sql?raw";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execute, runRaw, type SqlDb } from "../site/lib/sqlRunner";
import { compareResults } from "../site/lib/resultCompare";
import { checkSqlPolicy } from "../site/workspace/adapters/sql/policy";
import { CANDIDATES, renderBrief, verifyAll, type Verified } from "../../scripts/sqlQuestionsBrief";
import { assessReadiness } from "../site/lib/readiness";
import { normalizeDifficulty, setJsonFetcher, loadIndex, loadQuestion } from "../site/lib/data";
import type { Question, QuestionSummary, Topic } from "../site/types";
import type { Progress } from "../site/lib/progress";

const raw = (g: Record<string, string>) => Object.entries(g);
const lessonFiles = raw(import.meta.glob<string>("../site/content/lessons/*.md", { eager: true, query: "?raw", import: "default" }));
const cheatsheet = Object.values(import.meta.glob<string>("../site/content/cheatsheet.md", { eager: true, query: "?raw", import: "default" }))[0];
const questionFiles = import.meta.glob<Question>("../../public/data/q/*.json", { eager: true, import: "default" });
const indexFile = Object.values(import.meta.glob<QuestionSummary[]>("../../public/data/index.json", { eager: true, import: "default" }))[0];

const sqlBlocks = (body: string) => [...body.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1].trim());
const lesson = (prefix: string) => {
  const hit = lessonFiles.find(([p]) => p.split("/").pop()!.startsWith(prefix));
  if (!hit) throw new Error(`missing lesson ${prefix}`);
  return hit[1];
};

let db: SqlDb;
beforeAll(async () => {
  const pg = new PGlite();
  await pg.exec(northwind);
  db = pg as unknown as SqlDb;
}, 60_000);

describe("SQL-005: lesson and cheat-sheet examples return rows on the browser dataset", () => {
  it("lesson 06 HAVING example returns suppliers, and its threshold matches the prose", async () => {
    const body = lesson("06-");
    const sql = sqlBlocks(body).find((b) => /HAVING COUNT\(\*\)/.test(b) && /GROUP BY supplier_id/.test(b))!;
    expect(sql).toBeTruthy();
    const n = /HAVING COUNT\(\*\) >= (\d+)/.exec(sql)![1];
    expect(body).toContain(`suppliers with at least ${n} products`);
    const r = await execute(db, sql);
    expect(r.success).toBe(true);
    expect(r.row_count).toBeGreaterThan(0);
  });

  it("cheat-sheet GROUP BY / HAVING example returns rows", async () => {
    const sql = sqlBlocks(cheatsheet).find((b) => /HAVING SUM\(od\.quantity\)/.test(b))!;
    expect(sql).toBeTruthy();
    const r = await execute(db, sql);
    expect(r.success).toBe(true);
    expect(r.row_count).toBeGreaterThan(0);
  });

  it("no lesson or cheat-sheet sql block that runs returns zero rows", async () => {
    const cases = [
      ...lessonFiles.flatMap(([p, body]) => sqlBlocks(body).map((sql, i) => ({ where: `${p.split("/").pop()}#${i}`, sql }))),
      ...sqlBlocks(cheatsheet).map((sql, i) => ({ where: `cheatsheet#${i}`, sql })),
    ];
    const empty: string[] = [];
    for (const c of cases) {
      const r = await execute(db, c.sql);
      // Only queries can be "empty": DDL (CREATE, ALTER) returns no rows by design. Blocks that error are SQL-004 (retagging).
      if (!/^\s*(?:--[^\n]*\n\s*)*(?:SELECT|WITH)\b/i.test(c.sql)) continue;
      if (r.success && r.row_count === 0) empty.push(c.where);
    }
    expect(empty).toEqual([]);
  }, 120_000);
});

describe("SQL-011 (in-repo part): one difficulty vocabulary", () => {
  const LABELS = ["Easy", "Medium", "Hard"];

  it("normalizeDifficulty maps the two off-scale labels to Hard and keeps the rest", () => {
    expect(normalizeDifficulty("Advanced")).toBe("Hard");
    expect(normalizeDifficulty("Expert")).toBe("Hard");
    expect(normalizeDifficulty("Easy")).toBe("Easy");
    expect(normalizeDifficulty("Medium")).toBe("Medium");
    expect(normalizeDifficulty("Hard")).toBe("Hard");
    expect(normalizeDifficulty("Whatever")).toBe("Whatever");
  });

  it("every question and every index row uses Easy, Medium or Hard", () => {
    const offIndex = indexFile.filter((q) => !LABELS.includes(q.difficulty)).map((q) => `${q.number}:${q.difficulty}`);
    const offFiles = Object.values(questionFiles).filter((q) => !LABELS.includes(q.difficulty)).map((q) => `${q.number}:${q.difficulty}`);
    expect(offIndex).toEqual([]);
    expect(offFiles).toEqual([]);
  });

  it("the loaders normalise labels even if a data file still carries an old one", async () => {
    setJsonFetcher(async (path) => {
      if (path.endsWith("index.json")) return [{ number: 93, difficulty: "Advanced" }, { number: 96, difficulty: "Expert" }, { number: 1, difficulty: "Easy" }];
      return { number: 97, difficulty: "Expert" };
    });
    expect((await loadIndex()).map((q) => q.difficulty)).toEqual(["Hard", "Hard", "Easy"]);
    expect((await loadQuestion("x")).difficulty).toBe("Hard");
  });

  it("readiness counts an Advanced or Expert question as a hard solve, and times it against the Hard target", () => {
    const q = (n: number, difficulty: string): QuestionSummary => ({
      number: n, slug: `q${n}`, title: `Q${n}`, topic: "a", topicLabel: "a", difficulty, concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "",
    });
    const index = [q(1, "Hard"), q(2, "Advanced"), q(3, "Expert")];
    const topics: Topic[] = [{ slug: "a", label: "a", folder: "a", questions: [] }];
    const solved = { attempts: 1, solvedAt: "x", practiced: true, solveSec: 1200 };
    const p: Progress = { version: 1, questions: { 1: solved, 2: solved, 3: solved }, activeDays: [], cards: {} };
    const a = assessReadiness(index, topics, [], p, "2026-12-02").topics[0];
    expect(a.hardSolved).toBe(3);
    // 1200 s is exactly the 20-minute Hard target (time score 100, one attempt 100). With the old Medium fallback (12 min) the
    // time score was 60 and the efficiency 80 for the off-scale labels.
    expect(a.dims.efficiency.score).toBe(100);
  });
});

describe("SQL-011: the authoring brief for the new questions", () => {
  const briefPath = join(import.meta.dirname, "../../../docs/roadmap/PHASE3_SQL_QUESTIONS_BRIEF.md");
  let verified: Verified[];
  beforeAll(async () => { verified = await verifyAll(); }, 120_000);

  it("is the output of the generator on the practice database (run scripts/build-sql-questions-brief.ts when this fails)", () => {
    expect(readFileSync(briefPath, "utf8")).toBe(renderBrief(verified));
  });

  it("has an on-ramp of at least 15 single-table questions and 12 to 20 gap-filling ones, numbered after the bank", () => {
    const beginner = CANDIDATES.filter((c) => c.tier === "beginner");
    const gap = CANDIDATES.filter((c) => c.tier === "gap");
    expect(beginner.length).toBeGreaterThanOrEqual(15);
    expect(gap.length).toBeGreaterThanOrEqual(12);
    expect(gap.length).toBeLessThanOrEqual(20);
    const nos = CANDIDATES.map((c) => c.no);
    expect(new Set(nos).size).toBe(nos.length);
    expect(Math.min(...nos)).toBeGreaterThan(Math.max(...Object.values(questionFiles).map((q) => q.number)));
    for (const c of beginner) {
      expect(c.tables, `Q${c.no}`).toHaveLength(1);
      expect(c.reference, `Q${c.no}`).not.toMatch(/\b(JOIN|GROUP\s+BY|WITH|OVER|UNION|HAVING)\b/i);
    }
  });

  it("every reference returns rows on the practice database with only Easy, Medium or Hard labels and read-only safety (the view question needs own-tables)", () => {
    for (const v of verified) {
      expect(v.real.rows.length, `Q${v.c.no}`).toBeGreaterThan(0);
      expect(["Easy", "Medium", "Hard"], `Q${v.c.no}`).toContain(v.c.difficulty);
      expect(v.policy.problems, `Q${v.c.no}`).toEqual([]);
      expect(v.policy.level, `Q${v.c.no}`).toBe(v.c.no === 242 ? "own-tables" : "read-only");
    }
  });

  it("every reference is insensitive to the physical row order of the tables (graded with the stored sort rules)", async () => {
    const pg = new PGlite();
    await pg.exec(northwind);
    const shuffled = pg as unknown as SqlDb;
    await pg.exec("SET session_replication_role = replica");
    for (const t of ["order_details", "orders", "products", "customers", "employees", "suppliers", "categories", "shippers"]) {
      await pg.exec(`CREATE TEMP TABLE shuf AS SELECT * FROM ${t} ORDER BY md5(${t}::text) DESC; DELETE FROM ${t}; INSERT INTO ${t} SELECT * FROM shuf; DROP TABLE shuf;`);
    }
    for (const v of verified) {
      const again = await runRaw(shuffled, v.c.reference);
      const keys = v.c.orderBy ?? undefined;
      const r = compareResults(again.columns, again.rows, v.real.columns, v.real.rows, v.real.rows.length > 1, keys);
      expect(r.match, `Q${v.c.no}: ${r.feedback.join(" ")}`).toBe(true);
    }
    await pg.close();
  }, 120_000);

  it("MERGE is left out of the brief because the safety policy refuses it today", async () => {
    const merge = "MERGE INTO shippers s USING (VALUES ('X', 'y')) AS v(company_name, phone) ON s.company_name = v.company_name WHEN MATCHED THEN UPDATE SET phone = v.phone WHEN NOT MATCHED THEN INSERT (company_name, phone) VALUES (v.company_name, v.phone)";
    expect((await checkSqlPolicy(merge, "own-data")).allowed).toBe(false);
    expect((await checkSqlPolicy(`WITH m AS (${merge} RETURNING merge_action() AS a) SELECT * FROM m`, "own-data")).allowed).toBe(false);
  });
});
