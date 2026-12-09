// @vitest-environment node
// sqlviz audit F-05: an exercise loads only the enrichment files of its own domain (sql / py / daily), so a SQL question page
// no longer downloads the Python, pandas and NumPy chunks. This holds only if every item sits in a file of its own domain.
import { describe, expect, it } from "vitest";
import { enrichExercise, enrichmentFileDomain, exerciseDomain, loadEnrichment, resetEnrichmentCache } from "../site/workspace/sources/enrichment";
import type { ExerciseDef } from "../site/workspace/types";

const raw = import.meta.glob("../site/content/workspace/enrichment/*.json", { eager: true, import: "default" }) as Record<string, { items: Record<string, unknown> }>;

describe("enrichment files are split by domain", () => {
  it("every file has a known domain prefix and holds only items of that domain", () => {
    const wrong: string[] = [];
    for (const [path, f] of Object.entries(raw)) {
      const d = enrichmentFileDomain(path);
      expect(d, `${path} has a domain prefix (sql-, py-, python-, daily-)`).not.toBeNull();
      for (const id of Object.keys(f.items)) if (exerciseDomain(id) !== d) wrong.push(`${id} in ${path}`);
    }
    expect(wrong).toEqual([]);
  });

  it("loading one domain returns exactly that domain's items, and all domains together equal the full load", async () => {
    resetEnrichmentCache();
    const all = await loadEnrichment();
    const parts = await Promise.all(["sql", "py", "daily"].map((d) => loadEnrichment(d)));
    for (const [i, d] of ["sql", "py", "daily"].entries()) for (const id of parts[i].keys()) expect(exerciseDomain(id)).toBe(d);
    expect(parts.reduce((n, m) => n + m.size, 0)).toBe(all.size);
    expect(parts[0].has("sql:q01-product-revenue")).toBe(true);
    expect(parts[0].has("py:cart-line-total")).toBe(false);
  });

  it("enrichExercise still merges a SQL question's enrichment", async () => {
    resetEnrichmentCache();
    const all = await loadEnrichment();
    const e = all.get("sql:q01-product-revenue")!;
    expect(e).toBeTruthy();
    const base = { id: "sql:q01-product-revenue", hints: [], solution: { code: "SELECT 1" } } as unknown as ExerciseDef;
    resetEnrichmentCache();
    const merged = await enrichExercise(base);
    expect(merged).not.toBe(base);
  });
});
