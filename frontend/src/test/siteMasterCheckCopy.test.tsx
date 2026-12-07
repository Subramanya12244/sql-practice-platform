// Audit C-14: in the workspace result view a failed check says "Failed" first and puts its detail on its own line, so the check's
// name ("Output matches the expected output") no longer reads as a statement of success.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ResultsPanel } from "../site/workspace/panels/ResultsPanel";
import type { ExerciseSession } from "../site/workspace/useExerciseSession";

afterEach(cleanup);

const session = (passed: boolean) => ({
  outcome: { status: "ok", durationMs: 3, stdout: "0\n" },
  validation: { passed, tests: [{ name: "Output matches the expected output", passed, detail: passed ? undefined : "Line 1: expected 6, got 0" }] },
  feedback: [], internalError: null, busy: false, stale: false, phase: "idle",
}) as unknown as ExerciseSession;

describe("workspace check copy", () => {
  it("a failed check reads as failed, with its detail apart", () => {
    render(<ResultsPanel session={session(false)} />);
    const item = within(screen.getByRole("list", { name: "Checks" })).getByRole("listitem");
    expect(item.textContent).toBe("Failed · Output matches the expected outputLine 1: expected 6, got 0");
    expect(within(item).getByText("Line 1: expected 6, got 0").className).toMatch(/\bblock\b/);
  });
  it("a passed check has no Failed label", () => {
    render(<ResultsPanel session={session(true)} />);
    expect(within(screen.getByRole("list", { name: "Checks" })).getByRole("listitem").textContent).toBe("Output matches the expected output");
  });
});
