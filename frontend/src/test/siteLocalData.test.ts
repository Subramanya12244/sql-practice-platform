// @vitest-environment node
// Every browser-storage key the site writes is classified in lib/localData.ts (audit F-02, D10), so sign-out knows what is the
// learner's browser-only work and what is a device preference. A new `sqlp.` / `df.` literal that is not listed fails here.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LOCAL_KEYS, clearLearnerData, kindOf } from "../site/lib/localData";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? (n === "content" ? [] : walk(f)) : /\.(tsx?)$/.test(n) ? [f] : [];
  });

/** Storage-looking literals: "sqlp.x.y" or `sqlp.x.${...}` (the static part). */
function literals(): Map<string, string> {
  const found = new Map<string, string>();
  for (const f of walk(SITE)) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/["'`]((?:sqlp|df)\.[A-Za-z0-9_.:-]*)/g)) {
      const key = m[1];
      // "df.dropna" and friends (an all-lowercase single word) are pandas code in visuals and fixtures, not storage keys.
      if (/^df\.[a-z]+$/.test(key) || key === "df." || key === "sqlp.") continue;
      if (!found.has(key)) found.set(key, f.slice(SITE.length));
    }
  }
  return found;
}

describe("lib/localData registry", () => {
  it("classifies every storage key literal in the site source", () => {
    const missing = [...literals()].filter(([k]) => !kindOf(k) && !kindOf(`${k}x`)).map(([k, f]) => `${k} (${f})`);
    expect(missing, "add these keys to LOCAL_KEYS in lib/localData.ts").toEqual([]);
  });

  it("keeps theme and motion settings out of the learner data that sign-out may remove", () => {
    for (const k of ["sqlp.theme", "sqlp.themeStudio.v1", "sqlp.themeStudio.css", "sqlp.motionStudio.v1", "sqlp.visual.reduceMotion"]) expect(kindOf(k), k).toBe("preference");
  });

  it("the longest prefix wins and progress backups are learner data, the record itself is synced", () => {
    expect(kindOf("sqlp.public.progress")).toBe("synced");
    expect(kindOf("sqlp.public.progress.bak.1733000000000")).toBe("learner");
    expect(kindOf("sqlp.py.history.two-sum")).toBe("learner");
    expect(kindOf("sqlp.assess.practice.active")).toBe("learner");
    expect(kindOf("sqlp.dual.selection.v1")).toBe("learner"); // G: dual-format export selection
    expect(kindOf("someone.else")).toBeNull();
  });

  it("clearLearnerData removes only learner keys and survives blocked storage", () => {
    const store = new Map<string, string>([["sqlp.py.stats", "{}"], ["sqlp.resume.edits", "{}"], ["sqlp.theme", "dark"], ["sqlp.public.progress", "{}"], ["other", "1"]]);
    const storage = { get length() { return store.size; }, key: (i: number) => [...store.keys()][i] ?? null, removeItem: (k: string) => void store.delete(k) };
    expect(clearLearnerData(storage).sort()).toEqual(["sqlp.resume.edits"]);
    expect([...store.keys()].sort()).toEqual(["other", "sqlp.public.progress", "sqlp.py.stats", "sqlp.theme"]);
    const blocked = { get length(): number { throw new Error("SecurityError"); }, key: () => null, removeItem: () => undefined };
    expect(clearLearnerData(blocked)).toEqual([]);
    expect(Object.keys(LOCAL_KEYS).length).toBeGreaterThan(40);
  });
});
