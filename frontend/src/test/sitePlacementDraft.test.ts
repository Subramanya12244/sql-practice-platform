/**
 * Placement check drafts (brief Phase E), storage layer: the versioned record parses only when it is whole and consistent, older or
 * unknown versions and corrupted JSON are ignored without throwing, blocked storage is reported (not thrown), the key is learner data
 * that the sign-out cleanup removes, and "Ignore result" never drops a check in progress.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { PLACEMENT_ASSESSMENT, fromDraftItems, parseDraft, readDraft, removeDraft, writeDraft, type PlacementDraft } from "../site/components/placement/placementDraft";
import { PLACEMENT_DRAFT_KEY, PLACEMENT_KEY, clearPlacement, peekPlacementDraft, placementOutcome, savePlacement } from "../site/lib/placement";
import { clearLearnerData, kindOf } from "../site/lib/localData";

const draft = (over: Partial<PlacementDraft> = {}): PlacementDraft => ({
  v: 1, attemptId: "pl-abc123", assessment: PLACEMENT_ASSESSMENT, status: "in-progress",
  startedAt: "2026-12-25T04:00:00.000Z", updatedAt: "2026-12-25T04:05:00.000Z", index: 2,
  items: [
    { block: "py-basics", ref: "py:sum-list", domain: "python", topic: "python:fundamentals", difficulty: "Easy" },
    { block: "py-more", ref: "py:word-count", domain: "python", topic: "python:dsa", difficulty: "Medium" },
    { block: "sql-basics", ref: "sql:3", domain: "sql", topic: "sql:aggregations", difficulty: "Easy" },
  ],
  outcomes: { "py-basics": "passed", "py-more": "skipped" },
  open: { attempts: 1, passed: false, firstTry: false, spentMs: 42_000 },
  path: "unsure",
  ...over,
});
const raw = (x: unknown) => JSON.stringify(x);

beforeEach(() => localStorage.clear());

describe("parseDraft", () => {
  it("round-trips a valid draft", () => {
    const r = parseDraft(raw(draft()));
    expect(r).toEqual({ kind: "ok", draft: draft() });
  });

  it("no draft: none", () => {
    expect(parseDraft(null)).toEqual({ kind: "none" });
    expect(parseDraft("")).toEqual({ kind: "none" });
  });

  it("corrupted JSON or a wrong shape is ignored, never thrown", () => {
    for (const bad of ["{not json", "[]", "null", "42", raw({ v: 1 }), raw({ ...draft(), status: "done" }), raw({ ...draft(), attemptId: "x" }), raw({ ...draft(), items: [] })]) {
      expect(() => parseDraft(bad)).not.toThrow();
      expect(parseDraft(bad).kind).toBe("ignored");
    }
    expect(parseDraft("{not json")).toEqual({ kind: "ignored", reason: "corrupt" });
  });

  it("an older or newer version, or another set of blocks, is outdated", () => {
    expect(parseDraft(raw({ ...draft(), v: 0 }))).toEqual({ kind: "ignored", reason: "outdated" });
    expect(parseDraft(raw({ ...draft(), v: 2 }))).toEqual({ kind: "ignored", reason: "outdated" });
    expect(parseDraft(raw({ ...draft(), assessment: "placement-0:py-basics" }))).toEqual({ kind: "ignored", reason: "outdated" });
  });

  it("rejects inconsistent progress: a gap before the open task, an outcome after it, an unknown block, a pass without a submission", () => {
    expect(parseDraft(raw(draft({ outcomes: { "py-basics": "passed" } }))).kind).toBe("ignored"); // task 2 has no outcome
    expect(parseDraft(raw(draft({ outcomes: { "py-basics": "passed", "py-more": "skipped", "sql-basics": "missed" } }))).kind).toBe("ignored");
    expect(parseDraft(raw(draft({ outcomes: { "py-basics": "passed", nope: "passed" } as never }))).kind).toBe("ignored");
    expect(parseDraft(raw(draft({ open: { attempts: 0, passed: true, firstTry: null, spentMs: 0 } }))).kind).toBe("ignored");
    expect(parseDraft(raw(draft({ index: 9 }))).kind).toBe("ignored");
    // Out of curriculum order.
    const d = draft();
    expect(parseDraft(raw({ ...d, items: [d.items[1], d.items[0], d.items[2]] })).kind).toBe("ignored");
  });

  it("the path question step needs every task answered or skipped (completeness)", () => {
    const done = { "py-basics": "passed", "py-more": "skipped", "sql-basics": "missed" } as const;
    expect(parseDraft(raw(draft({ index: 3, outcomes: { ...done }, open: null, path: "engineer" })))).toMatchObject({ kind: "ok", draft: { index: 3, path: "engineer", open: null } });
    expect(parseDraft(raw(draft({ index: 3, outcomes: { "py-basics": "passed", "py-more": "skipped" }, open: null }))).kind).toBe("ignored");
  });
});

describe("storage", () => {
  it("write, read, remove", () => {
    expect(writeDraft(draft())).toBe(true);
    expect(readDraft()).toEqual({ kind: "ok", draft: draft() });
    removeDraft();
    expect(localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
  });

  it("blocked storage: write reports false, read counts as no draft, nothing throws", () => {
    const blocked = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => { throw new Error("SecurityError"); } };
    expect(writeDraft(draft(), blocked)).toBe(false);
    expect(readDraft(blocked)).toEqual({ kind: "none" });
    expect(() => removeDraft(blocked)).not.toThrow();
    expect(writeDraft(draft(), null)).toBe(false);
  });

  it("is learner data: the sign-out cleanup (clearLearnerData) removes it with the result", () => {
    expect(kindOf(PLACEMENT_DRAFT_KEY)).toBe("learner");
    writeDraft(draft());
    savePlacement(placementOutcome({ "py-basics": "passed" }, { at: "2026-12-25T00:00:00.000Z", sid: "pl-old" }));
    localStorage.setItem("sqlp.theme", "dark");
    const removed = clearLearnerData(localStorage);
    expect(removed).toEqual(expect.arrayContaining([PLACEMENT_DRAFT_KEY, PLACEMENT_KEY]));
    expect(localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    expect(localStorage.getItem("sqlp.theme")).toBe("dark");
  });

  it("Reset progress (clearPlacement()) drops the draft; Ignore result ({ draft: false }) keeps it", () => {
    writeDraft(draft());
    savePlacement(placementOutcome({}, { at: "2026-12-25T00:00:00.000Z", sid: "pl-old" }));
    clearPlacement({ draft: false });
    expect(localStorage.getItem(PLACEMENT_KEY)).toBeNull();
    expect(readDraft().kind).toBe("ok");
    clearPlacement();
    expect(localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
  });
});

describe("peekPlacementDraft (/daily)", () => {
  it("gives the question number of a check in progress", () => {
    writeDraft(draft());
    expect(peekPlacementDraft()).toEqual({ question: 3 });
  });

  it("null for no draft, a corrupted or outdated one, or one whose run is already saved as the result", () => {
    expect(peekPlacementDraft()).toBeNull();
    localStorage.setItem(PLACEMENT_DRAFT_KEY, "{oops");
    expect(peekPlacementDraft()).toBeNull();
    localStorage.setItem(PLACEMENT_DRAFT_KEY, raw({ ...draft(), v: 0 }));
    expect(peekPlacementDraft()).toBeNull();
    writeDraft(draft());
    savePlacement(placementOutcome({ "py-basics": "passed" }, { at: "2026-12-25T00:00:00.000Z", sid: "pl-abc123" }));
    expect(peekPlacementDraft()).toBeNull();
    expect(peekPlacementDraft({ getItem: () => { throw new Error("blocked"); } })).toBeNull();
  });
});

describe("fromDraftItems", () => {
  it("restores items, or null when a task no longer exists", () => {
    const items = draft().items;
    expect(fromDraftItems(items, () => true)?.map((x) => [x.block.id, x.item.ref])).toEqual([["py-basics", "py:sum-list"], ["py-more", "py:word-count"], ["sql-basics", "sql:3"]]);
    expect(fromDraftItems(items, (ref) => ref !== "sql:3")).toBeNull();
  });
});
