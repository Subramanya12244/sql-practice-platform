// Phase 5 fix round (agent FC): regressions for H-05 (mark understood), H-04 (one help threshold), H-02 (self-reported reviews are not
// graded), M-04 (the R12 guard reports what it did). Each test failed on the code the independent review (PHASE5_H_REVIEW.md) read.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LADDER, RULES, addDays, isMastered, neededHelp, revisionStats, reviewsByWeek, understoodRevision, type RevItem,
} from "../site/lib/revision";
import { HELPED_MIN_LEVEL, isHelpedLevel } from "../site/lib/learning/hintStages";

const now = new Date("2026-11-10T10:00:00Z"); // day 2026-11-10 (TZ=UTC)
const day = "2026-11-10";
const item = (o: Partial<RevItem> & { stage: number }): RevItem => ({
  due: day, interval: LADDER[o.stage], streak: 2, last: "2026-11-03T10:00:00.000Z", history: [{ at: "2026-11-01T10:00:00.000Z", ok: true }, { at: "2026-11-03T10:00:00.000Z", ok: true }], ...o,
});

describe("H-05 mark understood is capped and exactly reversible", () => {
  it("a mastered item (stage 4, streak 3) never gets a due date past 14 days from a mark, stays mastered, and un-marking restores it exactly", () => {
    const mastered = item({ stage: 4, streak: RULES.masteredAfter, due: addDays(day, 6) });
    expect(isMastered(mastered)).toBe(true);
    const marked = understoodRevision(mastered, true, now);
    expect(marked.due <= addDays(day, 14)).toBe(true); // was +30 days
    expect(marked.due >= mastered.due).toBe(true); // never shortens
    expect(isMastered(marked)).toBe(true);
    const back = understoodRevision(marked, false, now);
    expect(isMastered(back)).toBe(true); // never un-mastered by a toggle
    expect(back).toEqual(mastered);
  });
  it("a stage 4 item whose due is already further out keeps it, and un-marking restores it exactly", () => {
    const far = item({ stage: 4, streak: RULES.masteredAfter, due: addDays(day, 25) });
    const marked = understoodRevision(far, true, now);
    expect(marked.due).toBe(far.due);
    expect(understoodRevision(marked, false, now)).toEqual(far);
  });
  it("stage 3: marking changes nothing about the stage, so un-marking must not step back to stage 2", () => {
    const s3 = item({ stage: 3, streak: 2, due: addDays(day, 4) });
    const marked = understoodRevision(s3, true, now);
    expect(marked.stage).toBe(3);
    expect(marked.due <= addDays(day, 14)).toBe(true);
    const back = understoodRevision(marked, false, now);
    expect(back).toEqual(s3);
    expect(back.stage).toBe(3);
  });
  it("stages below 3 still step up by one on a mark and are restored exactly (no regression)", () => {
    const s1 = item({ stage: 1, streak: 2, due: addDays(day, 1) });
    const marked = understoodRevision(s1, true, now);
    expect([marked.stage, marked.interval, marked.due]).toEqual([2, 7, addDays(day, 7)]);
    expect(understoodRevision(marked, false, now)).toEqual(s1);
  });
  it("marking an item with no schedule seeds one; un-marking it keeps that seeded schedule (nothing to restore to)", () => {
    const seeded = understoodRevision(undefined, true, now);
    expect(seeded.stage).toBe(1);
    const back = understoodRevision(seeded, false, now);
    expect(back.understoodAt).toBeUndefined();
    expect(back.stage).toBe(0);
  });
  it("an old saved item marked before this fix (no stored pre-mark state) still un-marks like before", () => {
    const legacy: RevItem = { ...item({ stage: 2, due: addDays(day, 7) }), understoodAt: "2026-11-09T10:00:00.000Z", last: "2026-11-03T10:00:00.000Z" };
    const back = understoodRevision(legacy, false, now);
    expect([back.stage, back.understoodAt]).toEqual([1, undefined]);
  });
});

describe("H-04 one definition of help for both languages", () => {
  it("Python level 1 (the free concept hint) is not help; level 2 is; the threshold is the shared constant", () => {
    expect(neededHelp({ hints: 1 }, "python")).toBe(false);
    expect(neededHelp({ hints: 2 }, "python")).toBe(true);
    expect(neededHelp({ hints: HELPED_MIN_LEVEL }, "python")).toBe(isHelpedLevel(HELPED_MIN_LEVEL));
    expect(RULES.helpHintLevel).toBe(HELPED_MIN_LEVEL);
    expect("helpHintLevelPython" in RULES).toBe(false);
  });
});

describe("H-02 self-reported reviews are not graded evidence", () => {
  const rev = (history: RevItem["history"]): RevItem => item({ stage: 1, history });
  const r = {
    "sql:1": rev([{ at: "2026-11-10T08:00:00.000Z", ok: true, rev: true }]),
    "daily:d001#g1": rev([{ at: "2026-11-10T08:00:00.000Z", ok: true, rev: true, self: true }, { at: "2026-11-09T08:00:00.000Z", ok: true, rev: true, self: true }]),
    "day:d002": rev([{ at: "2026-11-08T08:00:00.000Z", ok: false, rev: true, self: true }]),
  };
  it("revisionStats counts graded reviews in week/all and reports self-reported ones apart", () => {
    const s = revisionStats(r, day);
    expect(s.week).toMatchObject({ reviews: 1, correct: 1 });
    expect(s.all.reviews).toBe(1);
    expect(s.self.week).toMatchObject({ reviews: 3, correct: 2 });
    expect(s.self.all.reviews).toBe(3);
  });
  it("the weekly remembered series excludes self-reported answers", () => {
    const pts = reviewsByWeek(r, day, 2);
    expect(pts.reduce((t, p) => t + p.reviews, 0)).toBe(1);
  });
});

// ── M-04: the R12 guard says what it did ─────────────────────────────────────────────────────────────────────────────────────
const KEY = "sqlp.public.progress";
async function fresh() { vi.resetModules(); return import("../site/lib/progress"); }

describe("M-04 a same-day correct review reports that the schedule did not change", () => {
  beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });
  it("reviewRef returns a result that says the pass was dropped by R12 and reviewQuestion passes it on", async () => {
    const t = new Date();
    const prev: RevItem = { due: addDays(t.toISOString().slice(0, 10), 3), interval: 3, streak: 1, stage: 1, last: new Date(t.getTime() - 3_600_000).toISOString(), history: [{ at: new Date(t.getTime() - 3_600_000).toISOString(), ok: true }] };
    localStorage.setItem(KEY, JSON.stringify({ version: 1, questions: {}, revision: { "sql:7": prev } }));
    const { reviewRefResult, reviewQuestion, getProgress } = await fresh();
    const res = reviewRefResult("sql:7", true, { kind: "sql" });
    expect(res.scheduled).toBe(false);
    expect(res.reason).toBe("same-day");
    expect(getProgress().revision?.["sql:7"].history).toHaveLength(1); // nothing written
    expect(reviewQuestion(7, true)).toMatchObject({ scheduled: false, reason: "same-day" });
    // a miss is never swallowed by the guard
    expect(reviewRefResult("sql:7", false, { kind: "sql" }).scheduled).toBe(true);
  });
});

import { markUnchanged, recordResult, startSession, summarise, type SessionItem } from "../site/lib/revisionSession";

describe("M-04 the session reports a same-day pass truthfully", () => {
  const it1: SessionItem = { ref: "sql:7", kind: "sql", title: "Q7", path: "/q/7", topic: "sql:joins", topicLabel: "Joins", difficulty: "Easy", reason: "stage 2 review", due: day, overdueDays: 0, mistakes: 0 };
  it("a remembered item flagged unchanged is counted as remembered in the session but reported as no schedule change", () => {
    const s0 = startSession([it1]);
    const { session, first } = recordResult(s0, "sql:7", true);
    expect(first).toBe(true);
    const s1 = markUnchanged(session, "sql:7");
    expect(s1.steps["sql:7"]).toMatchObject({ outcome: "remembered", unchanged: true });
    const sum = summarise(s1);
    expect(sum).toMatchObject({ reviewed: 1, remembered: 1, unchanged: 1 });
    expect(summarise(session).unchanged).toBe(0);
  });
});
