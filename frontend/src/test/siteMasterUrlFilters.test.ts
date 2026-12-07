// Audit C-05: list filters live in the address, so the nav, the topic pages and the learner model can deep-link into a slice.
import { describe, expect, it } from "vitest";
import { libOf, pyFilterFromSearch, pyFilterToSearch } from "../site/pages/PythonPracticePages";
import { questionFilterFromSearch, questionFilterToSearch } from "../site/pages/QuestionsPage";
import { assessSeedFromSearch } from "../site/components/assess/AssessSetup";

describe("/practice/python filter in the address", () => {
  it("reads the nav links ?lib=pandas and ?lib=numpy", () => {
    expect(pyFilterFromSearch("?lib=pandas").lib).toBe("pandas");
    expect(pyFilterFromSearch("?lib=numpy").lib).toBe("numpy");
  });
  it("reads category, difficulty, stage and q, and ignores unknown values", () => {
    const f = pyFilterFromSearch("?lib=pandas&category=etl&difficulty=MEDIUM&stage=2&q=merge");
    expect(f).toMatchObject({ lib: "pandas", category: "etl", difficulty: "Medium", stage: "2", q: "merge" });
    const bad = pyFilterFromSearch("?lib=polars&category=nope&difficulty=extreme&stage=99");
    expect(bad).toMatchObject({ lib: "", category: "", difficulty: "", stage: "" });
  });
  it("round-trips and writes nothing for the empty filter", () => {
    const f = pyFilterFromSearch("?lib=numpy&category=processing&difficulty=hard");
    expect(pyFilterToSearch(f)).toBe("?lib=numpy&category=processing&difficulty=hard");
    expect(pyFilterToSearch(pyFilterFromSearch(""))).toBe("");
  });
  it("libOf uses the learner-model taxonomy", () => {
    expect(libOf({ category: "processing", concepts: ["pandas", "groupby"], topic: "" })).toBe("pandas");
    expect(libOf({ category: "processing", concepts: ["numpy"], topic: "" })).toBe("numpy");
    expect(libOf({ category: "fundamentals", concepts: ["loops"], topic: "" })).toBe("python");
    expect(libOf({ category: "fundamentals", concepts: [], topic: "python-numpy" })).toBe("numpy");
  });
});

describe("/questions filter in the address", () => {
  it("reads topic and difficulty", () => {
    expect(questionFilterFromSearch("?topic=Left-Join&difficulty=hard")).toEqual({ topic: "left-join", level: "Hard", query: "" });
    expect(questionFilterFromSearch("?difficulty=weird").level).toBe("All");
  });
  it("round-trips", () => {
    const f = { topic: "cte", level: "Easy" as const, query: "rank" };
    expect(questionFilterFromSearch(questionFilterToSearch(f))).toEqual(f);
    expect(questionFilterToSearch({ topic: "", level: "All", query: "" })).toBe("");
  });
});

describe("/assessment/practice seed in the address", () => {
  it("topics imply their domains", () => {
    expect(assessSeedFromSearch("?topics=sql:joins,pandas:groupby")).toEqual({ domains: ["sql", "pandas"], topics: ["sql:joins", "pandas:groupby"] });
    expect(assessSeedFromSearch("?topic=sql:cte")).toEqual({ domains: ["sql"], topics: ["sql:cte"] });
  });
  it("reads domains and drops unknown ones", () => {
    expect(assessSeedFromSearch("?domain=python&domains=numpy,cobol")).toEqual({ domains: ["numpy", "python"] });
    expect(assessSeedFromSearch("")).toEqual({});
  });
});
