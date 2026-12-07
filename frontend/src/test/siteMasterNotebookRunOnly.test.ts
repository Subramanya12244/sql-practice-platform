// Audit C-07: an ungraded Run that errors is exploring. It is not a missed challenge in the notebook headline, and it does not
// clear "I understand this now". Stored data keeps its shape (runErrors still counts the runs).
import { describe, expect, it } from "vitest";
import { applyMistake, applyUnderstood, improvement, isRunOnly, mergeMistakes, type NotebookRow } from "../site/lib/mistakes";

const run = { ref: "py:x", kind: "python" as const, topic: "fundamentals", category: "runtime", graded: false };
const wrong = { ...run, graded: true };

describe("run errors in the notebook", () => {
  it("a run error alone is a run-only row", () => {
    const m = applyMistake(undefined, run, "2026-12-06T10:00:00.000Z");
    expect(m).toMatchObject({ count: 0, runErrors: 1 });
    expect(isRunOnly(m)).toBe(true);
    expect(isRunOnly(applyMistake(m, wrong, "2026-12-06T10:01:00.000Z"))).toBe(false);
  });
  it("a run does not clear understood, and a merge keeps the mark", () => {
    const failed = applyMistake(undefined, wrong, "2026-12-06T10:00:00.000Z");
    const understood = applyUnderstood(failed, true, "2026-12-06T10:05:00.000Z")!;
    const after = applyMistake(understood, run, "2026-12-06T10:10:00.000Z");
    expect(after.understood).toBe("2026-12-06T10:05:00.000Z");
    expect(after.runErrors).toBe(1);
    expect(mergeMistakes({ "py:x": after }, { "py:x": understood })["py:x"].understood).toBe("2026-12-06T10:05:00.000Z");
    // A graded failure still clears it.
    expect(applyMistake(after, wrong, "2026-12-06T10:20:00.000Z").understood).toBeUndefined();
  });
  it("the headline counts only rows with a failed submit or check", () => {
    const row = (ref: string, count: number, runErrors: number, status: NotebookRow["status"] = "open") =>
      ({ ref, kind: "python", topic: "fundamentals", topicLabel: "Fundamentals", title: ref, path: "/", difficulty: "Easy", categories: [], count, runErrors, lastAt: "", status, notes: [] }) as NotebookRow;
    expect(improvement([row("a", 0, 1), row("b", 2, 0), row("c", 1, 3, "solved")])).toMatchObject({ missed: 2, fixed: 1 });
  });
});
