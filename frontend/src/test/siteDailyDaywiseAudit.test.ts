// @vitest-environment node
// Every advertised day has a unique route, correct id/day/phase/prerequisite mapping and lesson + exercise files.
// The audit script (scripts/daily-daywise-audit.mjs) exits 1 on any broken mapping, route, prerequisite or exact duplicate.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CURRICULUM, dayHref, findDay, neighbours, sequenceFor } from "../site/lib/daily";

describe("day-wise route and content integrity", () => {
  it("the audit script finds no broken mapping, route, prerequisite or duplicate", () => {
    const r = spawnSync(process.execPath, [resolve(__dirname, "../../scripts/daily-daywise-audit.mjs")], { encoding: "utf8" });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.hard).toBe(0);
    expect(out.analystRoute.missing + out.engineerRoute.missing).toBe(0);
  });

  it("each path is a contiguous 1-180 sequence whose neighbours chain without gaps and whose routes resolve back", () => {
    for (const p of ["analyst", "engineer"] as const) {
      const seq = sequenceFor(p);
      expect(seq.map((d) => d.day)).toEqual(Array.from({ length: 180 }, (_, i) => i + 1));
      seq.forEach((d, i) => {
        const { prev, next } = neighbours(d, p);
        expect(prev?.id).toBe(seq[i - 1]?.id);
        expect(next?.id).toBe(seq[i + 1]?.id);
        expect(findDay(d.path, d.day)?.id).toBe(d.id);
      });
    }
    expect(new Set(CURRICULUM.days.map(dayHref)).size).toBe(270);
  });

  it("Day 90 has no next day until a path is chosen, then continues on that path", () => {
    const d90 = findDay("common", 90)!;
    expect(neighbours(d90, undefined).next).toBeUndefined();
    expect(neighbours(d90, "analyst").next?.id).toBe("a091");
    expect(neighbours(d90, "engineer").next?.id).toBe("e091");
    // A branch day's neighbours follow its own path whatever the learner's chosen path is.
    expect(neighbours(findDay("analyst", 91)!, "engineer").next?.id).toBe("a092");
    expect(neighbours(findDay("analyst", 91)!, undefined).prev?.id).toBe("d090");
  });
});
