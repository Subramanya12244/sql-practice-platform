/**
 * V-DOC-1: docs/SUPABASE.md holds the one authoritative, ordered list of Supabase migrations, and the README
 * links to it instead of keeping its own partial copy.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS = resolve(__dirname, "../../../supabase/migrations");
const DOC = readFileSync(resolve(__dirname, "../../../docs/SUPABASE.md"), "utf8");
const README = readFileSync(resolve(__dirname, "../../../README.md"), "utf8");

const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
// The "Applying migrations" section, up to the next level-2 heading.
const section = DOC.slice(DOC.indexOf("## Applying migrations"), DOC.indexOf("\n## ", DOC.indexOf("## Applying migrations") + 3));

describe("migration docs (V-DOC-1)", () => {
  it("finds the migration files", () => {
    expect(files.length).toBeGreaterThanOrEqual(15);
    expect(files.every((f) => /^\d{3}_[a-z0-9_]+\.sql$/.test(f))).toBe(true);
  });

  it("lists every migration file in numeric order, as one numbered list", () => {
    const listed = [...section.matchAll(/^(\d+)\. `(\d{3}_[a-z0-9_]+\.sql)`/gm)];
    expect(listed.map((m) => m[2])).toEqual(files);
    expect(listed.map((m) => Number(m[1]))).toEqual(files.map((_f, i) => i + 1));
    expect(listed.map((m) => Number(m[2].slice(0, 3)))).toEqual(files.map((f) => Number(f.slice(0, 3))));
  });

  it("states the re-run rules", () => {
    expect(section).toContain("Re-run 013 after 001.");
    expect(section).toContain("Re-run 014 after 002 or 006.");
  });

  it("has the read-only production check for 013, 014 and 015", () => {
    expect(section).toContain("### Verify production");
    expect(section).toContain("to_regprocedure('public.login_address_for_username(text)') is not null as has_013");
    expect(section).toContain("to_regclass('public.xp_catalog') is not null as has_014");
    expect(section).toContain("to_regprocedure('public.progress_reset_at(uuid)') is not null as has_015");
  });

  it("README links to the list and keeps no partial copy", () => {
    expect(README).toContain("docs/SUPABASE.md#applying-migrations");
    expect(README).not.toMatch(/supabase\/migrations\/\d{3}_/);
    expect(README).not.toMatch(/001[–-]00\d/);
  });
});
