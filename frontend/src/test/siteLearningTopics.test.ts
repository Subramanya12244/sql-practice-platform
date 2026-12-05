import { beforeAll, describe, expect, it } from "vitest";
import indexJson from "../../public/data/index.json";
import topicsJson from "../../public/data/topics.json";
import curriculumJson from "../site/content/daily/curriculum.json";
import { CLASSIFIABLE_DAILY_PHASES, DOMAIN_ORDER, LAB_TOPIC_IDS, TOPICS, catalogue, dependentsOf, topicById, topicOfDaily, topicOfPython, topicOfSql, topicTitle, topicsOfDomain } from "../site/lib/learning/topics";
import { PREREQUISITES } from "../site/lib/learningInsights";
import { loadExerciseIndex, type PyExerciseMeta } from "../site/lib/pyExercises";
import type { QuestionSummary } from "../site/types";

const index = indexJson as unknown as QuestionSummary[];
const days = import.meta.glob("../site/content/daily/days/*.json", { eager: true, import: "default" }) as Record<string, { id: string; guided?: unknown[]; independent?: unknown[] }>;
type Day = { id: string; day: number; title: string; phase: string };
const curriculum = curriculumJson as unknown as { days: Day[] };
const dayById = new Map(curriculum.days.map((d) => [d.id, d]));

let exercises: PyExerciseMeta[] = [];
/** The Phase 5 topics of a domain (without the Phase 6 lab topics, whose items are the lab catalogue; see siteLabItems.test.ts). */
const phase5 = (d: Parameters<typeof topicsOfDomain>[0]) => topicsOfDomain(d).filter((t) => !LAB_TOPIC_IDS.includes(t.id));
beforeAll(async () => { exercises = await loadExerciseIndex(); });

describe("taxonomy shape", () => {
  it("ids are unique, namespaced by domain, and every domain is present", () => {
    expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length);
    for (const t of TOPICS) expect(t.id.startsWith(`${t.domain}:`)).toBe(true);
    for (const d of DOMAIN_ORDER) expect(topicsOfDomain(d).length).toBeGreaterThan(0);
    // Phase 6 stage 5 (intended change): 3 SQL lab topics and 1 Python lab topic are appended; the Phase 5 counts are unchanged.
    expect(topicsOfDomain("sql")).toHaveLength(16 + 3);
    expect(topicsOfDomain("python")).toHaveLength(6 + 1);
    expect(phase5("sql")).toHaveLength(16);
    expect(phase5("python")).toHaveLength(6);
    expect([...LAB_TOPIC_IDS]).toEqual(["sql:etl", "sql:validation", "sql:window-business", "python:pipeline-design"]);
    expect(topicsOfDomain("pandas")).toHaveLength(4);
    expect(topicsOfDomain("numpy")).toHaveLength(1);
  });
  it("prerequisites exist, are never the topic itself, and form no cycle", () => {
    for (const t of TOPICS) for (const p of t.prerequisites) {
      expect(topicById(p), `${t.id} -> ${p}`).toBeTruthy();
      expect(p).not.toBe(t.id);
    }
    const visit = (id: string, path: string[]) => {
      expect(path.includes(id), `cycle ${[...path, id].join(" > ")}`).toBe(false);
      for (const p of topicById(id)!.prerequisites) visit(p, [...path, id]);
    };
    for (const t of TOPICS) visit(t.id, []);
  });
  it("the SQL prerequisites are the map learningInsights exports (one source)", () => {
    for (const [adv, pre] of Object.entries(PREREQUISITES)) expect(topicById(`sql:${adv}`)!.prerequisites).toEqual(pre.map((p) => `sql:${p}`));
    expect(topicById("sql:aggregations")!.prerequisites).toEqual([]);
    expect(dependentsOf("sql:left-join").map((t) => t.id)).toEqual(["sql:right-join", "sql:full-outer-join", "sql:self-join"]);
  });
  it("titles carry the domain name", () => {
    expect(topicTitle(topicById("sql:left-join"))).toBe("SQL LEFT JOIN");
    expect(topicTitle(topicById("pandas:grouping"))).toBe("Pandas Grouping and reshaping");
    expect(topicTitle(undefined, "x")).toBe("x");
  });
});

describe("SQL mapping", () => {
  it("the 16 index topics are exactly the 16 SQL topics, with the index labels", () => {
    const fromIndex = new Map(index.map((q) => [q.topic, q.topicLabel]));
    expect([...fromIndex.keys()].sort()).toEqual(phase5("sql").map((t) => t.sources.sqlTopic!).sort());
    for (const t of phase5("sql")) expect(t.label.toLowerCase()).toBe(fromIndex.get(t.sources.sqlTopic!)!.toLowerCase());
    expect((topicsJson as { slug: string }[]).map((t) => t.slug).sort()).toEqual([...fromIndex.keys()].sort());
  });
  it("every SQL question maps to exactly one known topic", () => {
    const unmapped = index.filter((q) => !topicById(topicOfSql(q)));
    expect(unmapped).toEqual([]);
    expect(index.length).toBeGreaterThanOrEqual(150);
    for (const t of phase5("sql")) expect(index.some((q) => topicOfSql(q) === t.id), t.id).toBe(true);
  });
});

describe("Python, Pandas and NumPy mapping", () => {
  it("every Python exercise maps to exactly one known topic; none unmapped", () => {
    const unmapped = exercises.filter((e) => !topicById(topicOfPython({ category: e.category, concepts: e.concepts, topic: e.topic })));
    expect(unmapped.map((e) => e.code)).toEqual([]);
    expect(exercises.length).toBeGreaterThanOrEqual(170);
  });
  it("Pandas and NumPy exercises leave the Python categories; their counts match the content", () => {
    const by = new Map<string, string[]>();
    for (const e of exercises) { const t = topicOfPython({ category: e.category, concepts: e.concepts, topic: e.topic }); by.set(t, [...(by.get(t) ?? []), e.code]); }
    const count = (id: string) => by.get(id)?.length ?? 0;
    expect(exercises.filter((e) => e.topic === "python-pandas")).toHaveLength(12);
    expect(exercises.filter((e) => e.topic === "python-numpy")).toHaveLength(4);
    expect(["pandas:cleaning", "pandas:grouping", "pandas:merging", "pandas:timeseries"].reduce((n, id) => n + count(id), 0)).toBe(12);
    expect(count("numpy:arrays")).toBe(4);
    // Each Pandas topic has items (no topic without content), and the split is the one documented in topics.ts.
    expect(by.get("pandas:cleaning")!.sort()).toEqual(["PY-012", "PY-151", "PY-154", "PY-158"]);
    expect(by.get("pandas:grouping")!.sort()).toEqual(["PY-013", "PY-153", "PY-159"]);
    expect(by.get("pandas:merging")!.sort()).toEqual(["PY-014", "PY-152", "PY-156"]);
    expect(by.get("pandas:timeseries")!.sort()).toEqual(["PY-155", "PY-157"]);
    // Every one of the 6 Python categories has items.
    for (const t of phase5("python")) expect(count(t.id), t.id).toBeGreaterThan(0);
    expect(phase5("python").reduce((n, t) => n + count(t.id), 0)).toBe(exercises.length - 16);
  });
  it("falls back to the stage when the category is missing or unknown", () => {
    expect(topicOfPython({ stage: 9 })).toBe("python:files");
    expect(topicOfPython({ category: "nope", stage: "14" })).toBe("python:etl");
    expect(topicOfPython({})).toBe("python:fundamentals");
    expect(topicOfPython({ category: "processing", tags: ["pandas merge", "left join"] })).toBe("pandas:merging");
    expect(topicOfPython({ category: "advanced", tags: ["NumPy vectorisation"] })).toBe("numpy:arrays");
  });
});

describe("Daily mapping", () => {
  it("every classified lesson maps to exactly one known topic; counts of unmapped are reported", () => {
    const rows: Record<string, { mapped: number; unmapped: number }> = {};
    let total = 0, mapped = 0, outside = 0;
    for (const f of Object.values(days)) {
      const day = dayById.get(f.id);
      expect(day, f.id).toBeTruthy();
      const n = (f.guided?.length ?? 0) + (f.independent?.length ?? 0);
      total += n;
      if (!CLASSIFIABLE_DAILY_PHASES.includes(day!.phase)) { outside += n; expect(topicOfDaily({ phase: day!.phase, topicHint: day!.title })).toBeNull(); continue; }
      const t = topicOfDaily({ phase: day!.phase, topicHint: day!.title });
      const r = (rows[day!.phase] ??= { mapped: 0, unmapped: 0 });
      if (t === null) r.unmapped += n; else { r.mapped += n; mapped += n; expect(topicById(t), `${day!.id} -> ${t}`).toBeTruthy(); }
    }
    // Counts measured on the content at the time of writing; a change in the curriculum shows up here and in the notes.
    // eslint-disable-next-line no-console
    console.info("daily exercises", { total, mapped, unmappedInClassifiablePhases: Object.values(rows).reduce((a, r) => a + r.unmapped, 0), inOtherPhases: outside, rows });
    expect(total).toBe(1869);
    expect(mapped).toBe(412);
    expect(Object.values(rows).reduce((a, r) => a + r.unmapped, 0)).toBe(168);
    expect(mapped + Object.values(rows).reduce((a, r) => a + r.unmapped, 0) + outside).toBe(total);
  });
  it("classifies lesson titles by rule", () => {
    expect(topicOfDaily({ phase: "sql-advanced", topicHint: "Window functions 1: OVER and PARTITION BY" })).toBe("sql:window-functions");
    expect(topicOfDaily({ phase: "sql-advanced", topicHint: "Recursive CTEs" })).toBe("sql:cte");
    expect(topicOfDaily({ phase: "sql-fundamentals", topicHint: "INNER JOIN" })).toBeNull();
    expect(topicOfDaily({ phase: "sql-fundamentals", topicHint: "GROUP BY and HAVING" })).toBe("sql:group-by-having");
    expect(topicOfDaily({ phase: "pandas", topicHint: "merge and join types" })).toBe("pandas:merging");
    expect(topicOfDaily({ phase: "pandas", topicHint: "Reading and writing CSV, Excel and JSON" })).toBeNull();
    expect(topicOfDaily({ phase: "numpy", topicHint: "ndarray basics" })).toBe("numpy:arrays");
    expect(topicOfDaily({ phase: "python-intermediate", topicHint: "CSV and JSON" })).toBe("python:files");
    expect(topicOfDaily({ phase: "python-intermediate", topicHint: "Git and GitHub" })).toBeNull();
    expect(topicOfDaily({ phase: "python-fundamentals", topicHint: "Lists" })).toBe("python:fundamentals");
    expect(topicOfDaily({ phase: "excel", topicHint: "Pivot tables" })).toBeNull();
    expect(topicOfDaily({})).toBeNull();
  });
});

describe("catalogue", () => {
  it("lists every item once, with domain, topic and difficulty", () => {
    const c = catalogue(index, exercises);
    expect(c).toHaveLength(index.length + exercises.length);
    expect(new Set(c.map((x) => x.ref)).size).toBe(c.length);
    for (const x of c) { expect(topicById(x.topic)?.domain).toBe(x.domain); expect(["Easy", "Medium", "Hard"]).toContain(x.difficulty); }
    expect(c.find((x) => x.ref === "py:pandas-merge-validate")).toMatchObject({ domain: "pandas", topic: "pandas:merging", difficulty: "Medium" });
  });
  it("drops an item of an unknown topic and counts Advanced and Expert as Hard", () => {
    const c = catalogue([{ number: 1, topic: "nope", difficulty: "Easy" }, { number: 2, topic: "cte", difficulty: "Expert" }], []);
    expect(c).toEqual([{ ref: "sql:2", domain: "sql", topic: "sql:cte", difficulty: "Hard" }]);
  });
});
