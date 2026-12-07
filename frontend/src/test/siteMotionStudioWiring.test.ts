// @vitest-environment node
// No dead switches: every effect key is read by code outside lib/motion-studio, and each has a page-level consumer.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const script = join(__dirname, "..", "..", "scripts", "check-motion-wiring.mjs");
const run = (...args: string[]) => JSON.parse(execFileSync(process.execPath, [script, "--json", ...args], { encoding: "utf8" })) as { failed: string[]; report: { key: string; readers: string[]; pageConsumers: string[] }[] };

describe("check-motion-wiring", () => {
  it("every MotionEffectKey has a consumer in src outside lib/motion-studio and the Studio", () => {
    const r = run();
    expect(r.report.map((x) => x.key).sort()).toEqual(["ambient", "countUp", "hover", "pageTransitions", "scrollReveal", "scrollStory"]);
    expect(r.failed).toEqual([]);
    for (const x of r.report) expect(x.readers.length, x.key).toBeGreaterThan(0);
  });
  it("strict: every effect also changes a real page (a page-level file uses the primitive)", () => {
    expect(run("--strict").failed).toEqual([]);
  });
});
