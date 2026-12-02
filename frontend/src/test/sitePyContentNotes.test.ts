// PY-013: the data engineering pages promise only what exists, and every note links to something runnable or guided.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadAllNotes } from "../site/lib/learning";
import { loadExerciseIndex } from "../site/lib/pyExercises";
import { loadProjectIndex } from "../site/lib/projects";
import { practiceLinks } from "../site/lib/notePractice";
import registry from "../site/content/tracks.json";

const DE = new Set(["python", "etl", "warehousing", "spark", "airflow", "dbt", "cloud"]);
const page = readFileSync(path.resolve(__dirname, "../site/pages/DataEngineeringPage.tsx"), "utf8");

describe("PY-013 wording", () => {
  it("no longer claims runnable exercises for every topic", () => {
    expect(page).not.toMatch(/Every topic has notes, diagrams, exercises and interview questions/);
    expect(page).toMatch(/self-check/i);
    expect(page).toMatch(/Spark, Airflow, dbt and cloud/);
    expect(page).not.toMatch(/diagrams, mind maps, exercises and projects/);
  });
});

describe("PY-013 links", () => {
  it("every data engineering note links to at least one real project or Python problem, and every link resolves", async () => {
    const [notes, projects, exercises] = await Promise.all([loadAllNotes(), loadProjectIndex(), loadExerciseIndex()]);
    const projectSlugs = new Set(projects.map((p) => p.slug));
    expect(projectSlugs.size).toBe(registry.projects.length);
    const de = notes.filter((n) => DE.has(n.category));
    expect(de.length).toBe(102);
    const bad: string[] = [];
    for (const n of de) {
      for (const s of n.projects) if (!projectSlugs.has(s)) bad.push(`${n.slug}: unknown project ${s}`);
      const links = practiceLinks(n, projects, exercises);
      if (links.length === 0) bad.push(`${n.slug}: no practice link`);
      for (const l of links) if (!/^\/(projects-lab|practice\/python)\/[a-z0-9-]+$/.test(l.to)) bad.push(`${n.slug}: odd link ${l.to}`);
    }
    expect(bad).toEqual([]);
  });

  it("a Python note lists its problems easiest first (at most 4) before its projects; other tracks list projects", async () => {
    const [notes, projects, exercises] = await Promise.all([loadAllNotes(), loadProjectIndex(), loadExerciseIndex()]);
    const pandas = notes.find((n) => n.slug === "python-pandas")!;
    const links = practiceLinks(pandas, projects, exercises);
    const ex = links.filter((l) => l.kind === "Python problem");
    expect(ex.length).toBeGreaterThanOrEqual(4);
    expect(ex.length).toBeLessThanOrEqual(4);
    expect(ex[0].meta).toBe("Easy");
    expect(links.findIndex((l) => l.kind === "Project")).toBeGreaterThan(links.map((l) => l.kind).lastIndexOf("Python problem"));
    const spark = notes.find((n) => n.slug === "spark-dataframes")!;
    expect(practiceLinks(spark, projects, exercises).map((l) => l.to)).toEqual(["/projects-lab/pyspark-transformation"]);
  });
});
