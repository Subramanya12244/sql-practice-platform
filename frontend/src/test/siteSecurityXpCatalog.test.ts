// @vitest-environment node
// DL-016: migration 014 keeps a server-side catalogue of the exercise ids that may earn XP. This test keeps that
// catalogue equal to what the app itself can produce, so an honest learner never loses XP to a stale catalogue and
// a new exercise never goes unnoticed.
//
// Regenerate after adding or removing content:
//   cd frontend && XP_CATALOG_WRITE=1 npx vitest run src/test/siteSecurityXpCatalog.test.ts
// then apply the updated supabase/migrations/014_xp_catalog_guard.sql again (it is safe to re-run).
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAllExercises } from "../site/lib/pyExercises";
import { loadAllScenarios } from "../site/lib/scenarios";
import { loadAllNotes } from "../site/lib/learning";
import { loadAllLessons } from "../site/lib/content";
import questionIndex from "../../public/data/index.json";

const MIGRATION = new URL("../../../supabase/migrations/014_xp_catalog_guard.sql", import.meta.url);
const BEGIN = "-- BEGIN GENERATED CATALOG (frontend/src/test/siteSecurityXpCatalog.test.ts)";
const END = "-- END GENERATED CATALOG";

export type Catalog = Record<"question" | "python" | "scenario" | "lesson" | "note", string[]>;

const days = import.meta.glob("../site/content/daily/days/*.json", { eager: true, import: "default" }) as Record<string, { id: string; guided?: { id: string }[]; independent?: { id: string }[] }>;

async function appCatalog(): Promise<Catalog> {
  const lessons = await loadAllLessons();
  const course = lessons.flatMap((l) => l.segments.filter((s) => s.kind === "exercise").map((s) => `${l.slug}#${(s as { exercise: { index: number } }).exercise.index}`));
  const daily = Object.values(days).flatMap((d) => [...(d.guided ?? []), ...(d.independent ?? [])].map((e) => `daily:${d.id}#${e.id}`));
  const sorted = (xs: string[]) => [...new Set(xs)].sort();
  return {
    question: sorted((questionIndex as { number: number }[]).map((q) => String(q.number))),
    python: sorted((await loadAllExercises()).map((e) => e.slug)),
    scenario: sorted((await loadAllScenarios()).map((s) => s.slug)),
    lesson: sorted([...course, ...daily]),
    note: sorted((await loadAllNotes()).map((n) => n.slug)),
  };
}

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
function render(c: Catalog): string {
  const parts: string[] = [];
  for (const kind of Object.keys(c) as (keyof Catalog)[]) {
    const keys = c[kind];
    for (let i = 0; i < keys.length; i += 40) {
      parts.push(`insert into public.xp_catalog (kind, key) select ${lit(kind)}, unnest(array[${keys.slice(i, i + 40).map(lit).join(", ")}]) on conflict do nothing;`);
    }
  }
  return parts.join("\n");
}

/** Catalogue rows declared in the migration, parsed back from its SQL text. */
export function parseCatalog(sql: string): Catalog {
  const block = sql.slice(sql.indexOf(BEGIN), sql.indexOf(END));
  const out: Catalog = { question: [], python: [], scenario: [], lesson: [], note: [] };
  for (const m of block.matchAll(/select '(\w+)', unnest\(array\[(.*?)\]\) on conflict/g)) {
    const keys = [...m[2].matchAll(/'((?:[^']|'')*)'/g)].map((x) => x[1].replace(/''/g, "'"));
    out[m[1] as keyof Catalog].push(...keys);
  }
  for (const k of Object.keys(out) as (keyof Catalog)[]) out[k].sort();
  return out;
}

describe("XP catalogue (migration 014)", () => {
  it("equals the exercises the app can produce", async () => {
    const want = await appCatalog();
    if (process.env.XP_CATALOG_WRITE) {
      const sql = readFileSync(MIGRATION, "utf8");
      const head = sql.slice(0, sql.indexOf(BEGIN) + BEGIN.length);
      const tail = sql.slice(sql.indexOf(END));
      writeFileSync(MIGRATION, `${head}\n${render(want)}\n${tail}`);
    }
    const got = parseCatalog(readFileSync(MIGRATION, "utf8"));
    for (const kind of Object.keys(want) as (keyof Catalog)[]) expect({ kind, keys: got[kind] }).toEqual({ kind, keys: want[kind] });
  });

  it("covers every key shape the client can award (sanity of the generator)", async () => {
    const c = await appCatalog();
    expect(c.question.length).toBe(150);
    expect(c.python.length).toBeGreaterThanOrEqual(150);
    expect(c.scenario.length).toBeGreaterThan(0);
    expect(c.note.length).toBeGreaterThan(100);
    expect(c.lesson.filter((k) => k.startsWith("daily:")).length).toBeGreaterThan(1500);
    expect(c.lesson.filter((k) => !k.startsWith("daily:")).length).toBeGreaterThan(10);
    // Every track topic of migration 006 is a real note.
    const tracks = (await import("../site/content/tracks.json")).default as { tracks: { topics: { slug: string }[] }[] };
    for (const t of tracks.tracks) for (const topic of t.topics) expect(c.note).toContain(topic.slug);
  });
});
