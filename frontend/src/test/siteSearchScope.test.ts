import { describe, expect, it } from "vitest";
import { labDocs, search, type SearchDoc } from "../site/lib/searchIndex";
import { LAB_ITEMS } from "../site/lib/lab/items";

const doc = (kind: SearchDoc["kind"], title: string, path: string, text = ""): SearchDoc => ({ kind, title, path, text });

describe("global search ranking", () => {
  const docs = [
    doc("Lesson", "Day 112: Analytical SQL on API data", "/daily/analyst/day/112"),
    doc("Lesson", "Day 12: while loops, break and continue", "/daily/day/12"),
    doc("Tool", "ETL pipeline builder", "/etl-builder", "Labs source to load"),
    doc("Exercise", "PY-085 Log ETL Step Metrics", "/practice/python/log-etl"),
    doc("Note", "ETL architecture", "/notes/etl-architecture"),
  ];
  it("a whole-phrase title match beats a lookalike number", () => {
    expect(search(docs, "day 12")[0].path).toBe("/daily/day/12");
  });
  it("a tool or page comes before notes and exercises for the same word", () => {
    const hits = search(docs, "etl");
    expect(hits[0].kind).toBe("Tool");
    expect(hits.map((h) => h.kind)).toContain("Exercise");
  });
  it("finds a page by what its description says", () => {
    expect(search(docs, "source load").map((h) => h.path)).toEqual(["/etl-builder"]);
  });
});

describe("R23: lab case studies and debugging challenges are searchable", () => {
  const docs = labDocs(LAB_ITEMS);
  it("one entry per case study (titled by the case) and per debugging challenge", () => {
    const cases = docs.filter((d) => d.kind === "Case");
    const debug = docs.filter((d) => d.kind === "Debug");
    expect(cases.length).toBe(new Set(LAB_ITEMS.filter((i) => i.ref.startsWith("case:")).map((i) => i.ref.split("#")[0])).size);
    expect(debug.length).toBe(LAB_ITEMS.filter((i) => i.ref.startsWith("debug:")).length);
    expect(new Set(docs.map((d) => d.path)).size).toBe(docs.length);
    const churn = cases.find((d) => d.path === "/lab/cases/customer-churn-drivers")!;
    expect(churn.title).toBe("What drives churn?");
    expect(debug.every((d) => d.path.startsWith("/lab/debug/") && d.title.length > 0)).toBe(true);
  });
  it("search finds a case by a task title word and a debugging challenge by its title", () => {
    expect(search(docs, "churn").map((h) => h.path)).toContain("/lab/cases/customer-churn-drivers");
    expect(search(docs, "cancelled orders").map((h) => h.path)).toContain("/lab/debug/py-chained-assignment-cancelled");
  });
});
