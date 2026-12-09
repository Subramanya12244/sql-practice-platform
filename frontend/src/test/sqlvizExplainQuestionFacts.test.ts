// @vitest-environment node
/** questionFacts reads every SQL question's own fields without changing or paraphrasing them. */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { expectedColumnsOf, markdownTables, questionFacts, tableCells } from "../site/lib/questionFacts";
import type { Question } from "../site/types";

const dir = resolve(__dirname, "../../public/data/q");
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();

describe("questionFacts", () => {
  it("parses table cells, escaped pipes and markdown marks", () => {
    expect(tableCells("| a | b \\| c | `d` |")).toEqual(["a", "b | c", "`d`"]);
    expect(markdownTables("x\n| A | B |\n|---|---|\n| 1 | **two** |\n\ny")).toEqual([[["A", "B"], ["1", "two"]]]);
    expect(expectedColumnsOf("no table here")).toEqual({ columns: [], sampleColumns: [] });
    expect(questionFacts(null)).toBeUndefined();
    expect(questionFacts({ title: " T " })).toMatchObject({ title: "T", pitfalls: [], expectedColumns: [], orderBy: [], sortRequired: false });
  });

  it(`every question (${files.length}) yields its objective, columns and pitfalls verbatim; columns match the sample header`, () => {
    expect(files.length).toBeGreaterThanOrEqual(150);
    for (const f of files) {
      const q = JSON.parse(readFileSync(resolve(dir, f), "utf8")) as Question;
      const facts = questionFacts(q)!;
      expect(facts.objective, f).toBe(q.objective.trim());
      expect(facts.pitfalls, f).toEqual(q.pitfalls.map((p) => p.trim()).filter(Boolean));
      expect(facts.expectedColumns.length, f).toBeGreaterThan(0);
      expect(facts.expectedColumns.map((c) => c.name.toLowerCase()), f).toEqual(facts.sampleColumns.map((c) => c.toLowerCase()));
      for (const c of facts.expectedColumns) expect(c.description.length, `${f} ${c.name}`).toBeGreaterThan(0);
      expect(facts.sortRequired, f).toBe(Boolean(q.sortRequired));
    }
  });
});
