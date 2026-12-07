// Audit C-10: the Daily hub's revision list comes from the one due selector, so a Daily exercise missed in a lesson shows on
// /daily as well as on /review, and /review no longer calls it "marked for revision" (nothing was marked).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { RevisionPanel } from "../site/components/daily/DailyDashboard";
import { replaceProgress, resetProgress, today, type Progress } from "../site/lib/progress";
import { EMPTY_DAILY } from "../site/lib/dailyProgress";
import { scheduledItems } from "../site/lib/revision";
import { sequenceFor } from "../site/lib/daily";

afterEach(cleanup);
beforeEach(() => { localStorage.clear(); resetProgress(); });

const yesterday = new Date(Date.now() - 86400000).toISOString();
const progress = {
  version: 1, activeDays: [], cards: {}, questions: {}, revision: {}, daily: EMPTY_DAILY,
  mistakes: { "daily:d001#g1": { ref: "daily:d001#g1", kind: "sql", topic: "daily", categories: { "wrong-result": 1 }, count: 1, runErrors: 0, firstAt: yesterday, lastAt: yesterday } },
} as unknown as Progress;

describe("Daily revision list", () => {
  it("/review gives a missed Daily exercise its own reason", () => {
    const [d] = scheduledItems({ progress, index: [], exercises: [] }, today());
    expect(d).toMatchObject({ ref: "daily:d001#g1", reason: "missed in the lesson" });
    expect(d.due <= today()).toBe(true);
  });
  it("the Daily hub lists the day of a missed exercise, with the reason", async () => {
    replaceProgress(progress);
    const view = { progress, state: EMPTY_DAILY, path: undefined, seq: sequenceFor(undefined), revisions: {} };
    render(<MemoryRouter><RevisionPanel view={view} /></MemoryRouter>);
    const panel = await screen.findByRole("region", { name: "Revision schedule" });
    await waitFor(() => expect(within(panel).getByText(/exercise g1 missed/)).toBeTruthy());
    expect(within(panel).getByRole("link", { name: /Revise/ })).toBeTruthy();
    expect(within(panel).queryByText(/Finish a day to start/)).toBeNull();
  });
});

describe("Daily lesson resources link Visual Notes (C-11)", () => {
  it("adds a Visual note link for a related question or exercise only", async () => {
    const { Resources } = await import("../site/pages/DailyPages");
    render(<MemoryRouter><Resources links={[
      { kind: "Note", title: "Joins", path: "/notes/joins" },
      { kind: "Question", title: "Q1 Product Revenue", path: "/questions/q01-product-revenue" },
      { kind: "Python exercise", title: "PY-021 Average", path: "/practice/python/average-ignoring-none" },
    ]} /></MemoryRouter>);
    const notes = screen.getAllByRole("link", { name: /^Visual note/ }).map((a) => a.getAttribute("href"));
    expect(notes).toEqual(["/visual-notes/sql/q01-product-revenue", "/visual-notes/python/average-ignoring-none"]);
  });
});
