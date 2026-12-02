// Pure logic behind the /dashboard bubbles and stats and the /daily journey: arming rule, count and fill maths, concept rows,
// bubble sizing, journey milestones and segments. Progress definitions are not tested here (they live in their own tests);
// these tests check that the new code arranges them faithfully.
import { describe, expect, it } from "vitest";
import { shouldArm } from "../site/components/dash/useFirstView";
import { countProgress, fillScale } from "../site/components/dash/DashMotion";
import { conceptBubbleSize, conceptPill, conceptRows, skillBubbleSize, skillKind, skillPill } from "../site/components/dash/dashModel";
import { STATUS_WORDS, journeyMilestones, journeyShare, segmentAfter } from "../site/components/daily-motion/journeyModel";
import { BRANCH_DAYS, CURRICULUM, phasesFor, sequenceFor } from "../site/lib/daily";
import { currentDay, type DailyState } from "../site/lib/dailyProgress";
import { NOTE_CATEGORIES } from "../site/lib/learning";

describe("shouldArm", () => {
  it("arms only elements that start below the fold; anything already on screen snaps", () => {
    expect(shouldArm(1200, 900)).toBe(true);
    expect(shouldArm(900 * 0.92, 900)).toBe(true);
    expect(shouldArm(400, 900)).toBe(false);
    expect(shouldArm(-300, 900)).toBe(false);
  });
  it("never arms on garbage input", () => {
    expect(shouldArm(NaN, 900)).toBe(false);
    expect(shouldArm(1200, 0)).toBe(false);
    expect(shouldArm(Infinity, 900)).toBe(false);
  });
});

describe("count and fill maths", () => {
  it("count progress eases from 0 to 1 and is clamped", () => {
    expect(countProgress(0, 900)).toBe(0);
    expect(countProgress(900, 900)).toBe(1);
    expect(countProgress(5000, 900)).toBe(1);
    expect(countProgress(-10, 900)).toBe(0);
    expect(countProgress(450, 900)).toBeGreaterThan(0.5); // ease-out: past halfway at half time
    expect(countProgress(10, 0)).toBe(1);
  });
  it("fill scale is a safe 0..1", () => {
    expect(fillScale(3, 12)).toBe(0.25);
    expect(fillScale(20, 12)).toBe(1);
    expect(fillScale(-1, 12)).toBe(0);
    expect(fillScale(1, 0)).toBe(0);
    expect(fillScale(NaN, 10)).toBe(0);
  });
});

describe("concept rows and bubbles", () => {
  const first = NOTE_CATEGORIES[0];
  const de = NOTE_CATEGORIES.find((c) => c.group === "de")!;
  const notes = [
    { slug: "n1", category: first.slug, questions: [1, 2] },
    { slug: "n2", category: first.slug, questions: [2, 3] },
    { slug: "n3", category: de.slug, questions: [] },
  ];
  const progress = { read: { n1: "2026-01-01" }, questions: { 2: { solvedAt: "x" }, 3: {} } as Record<number, { solvedAt?: string }> };
  const rows = conceptRows(notes, progress);

  it("one row per category in the app's order, with the same read and solved counts the Concept progress card uses", () => {
    expect(rows.map((r) => r.slug)).toEqual(NOTE_CATEGORIES.map((c) => c.slug));
    const r = rows[0];
    expect(r).toMatchObject({ notes: 2, read: 1, questions: 3, solved: 1, href: `/notes#cat-${first.slug}` }); // questions are de-duplicated: 1,2,3
    expect(rows.find((x) => x.slug === de.slug)).toMatchObject({ notes: 1, read: 0, questions: 0, href: `/data-engineering#${de.slug}` });
  });
  it("empty progress gives zeros, never NaN", () => {
    const empty = conceptRows([], { questions: {} });
    expect(empty.every((r) => r.read === 0 && r.solved === 0 && r.notes === 0)).toBe(true);
    expect(conceptPill(empty[0])).toBe(empty[0].label);
  });
  it("pill text carries the progress so it reads without hover", () => {
    expect(conceptPill(rows[0])).toBe(`${first.label} · 1/2`);
    expect(skillPill({ label: "SQL", done: 3, total: 12 })).toBe("SQL · 3/12");
    expect(skillPill({ label: "Spark", done: 0, total: 0 })).toBe("Spark");
  });
  it("size grows with progress", () => {
    expect(skillBubbleSize("not-assessed")).toBe("sm");
    expect(skillBubbleSize("started")).toBe("md");
    expect(skillBubbleSize("practicing")).toBe("md");
    expect(skillBubbleSize("completed")).toBe("lg");
    expect(skillBubbleSize("mastered")).toBe("lg");
    expect(conceptBubbleSize({ read: 0, notes: 4 })).toBe("sm");
    expect(conceptBubbleSize({ read: 2, notes: 4 })).toBe("md");
    expect(conceptBubbleSize({ read: 4, notes: 4 })).toBe("lg");
    expect(conceptBubbleSize({ read: 0, notes: 0 })).toBe("sm");
  });
  it("every skill id has a kind", () => {
    expect(skillKind("sql")).toBe("sql");
    expect(skillKind("python")).toBe("python");
    expect(skillKind("spark")).toBe("data-engineering");
    expect(skillKind("unknown-skill")).toBe("neutral");
  });
});

const doneDays = (ids: string[]): DailyState => ({ days: Object.fromEntries(ids.map((id) => [id, { completedAt: "2026-01-02T00:00:00.000Z" }])) } as DailyState);
const idsOfPhase = (phase: string) => CURRICULUM.days.filter((d) => d.phase === phase).map((d) => d.id);

describe("journeyMilestones", () => {
  it("a new learner on the common core sees the 8 common phases, the first current, the rest not started", () => {
    const m = journeyMilestones(undefined, { days: {} });
    expect(m.map((x) => x.id)).toEqual(phasesFor(undefined).map((p) => p.id));
    expect(m).toHaveLength(8);
    expect(m[0].status).toBe("current");
    expect(m.slice(1).every((x) => x.status === "upcoming")).toBe(true);
    expect(m[0]).toMatchObject({ done: 0, action: "Start Day 1", href: "/daily/day/1" });
  });
  it("a finished phase is completed and links to review; the next phase becomes current", () => {
    const m = journeyMilestones(undefined, doneDays(idsOfPhase("python-fundamentals")));
    expect(m[0]).toMatchObject({ status: "completed", done: 15, total: 15, action: "Review Day 1" });
    expect(m[1].status).toBe("current");
    expect(m[1].action).toBe("Start Day 16");
  });
  it("a phase with some days done continues at its first unfinished day", () => {
    const ids = idsOfPhase("python-fundamentals");
    const m = journeyMilestones(undefined, doneDays(ids.slice(0, 3)));
    expect(m[0]).toMatchObject({ status: "current", done: 3, action: "Continue Day 4" });
  });
  it("work done out of order marks a later phase as started, not current", () => {
    const m = journeyMilestones(undefined, doneDays([idsOfPhase("sql-fundamentals")[0]]));
    expect(m.find((x) => x.id === "sql-fundamentals")?.status).toBe("started");
    expect(m[0].status).toBe("current");
  });
  it("the current milestone always agrees with currentDay from lib/dailyProgress", () => {
    for (const state of [{ days: {} }, doneDays(idsOfPhase("python-fundamentals")), doneDays(idsOfPhase("python-fundamentals").concat(idsOfPhase("python-intermediate")))] as DailyState[]) {
      const cur = currentDay(sequenceFor(undefined), state)!;
      expect(journeyMilestones(undefined, state).find((x) => x.status === "current")?.id).toBe(cur.phase);
    }
  });
  it("a chosen path adds that path's phases (and not the other's)", () => {
    const a = journeyMilestones("analyst", { days: {} });
    const e = journeyMilestones("engineer", { days: {} });
    expect(a.map((x) => x.id)).toEqual(phasesFor("analyst").map((p) => p.id));
    expect(a.some((x) => x.id === "excel")).toBe(true);
    expect(a.some((x) => x.id === "etl")).toBe(false);
    expect(e.some((x) => x.id === "etl")).toBe(true);
    expect(a.reduce((s, x) => s + x.total, 0)).toBe(90 + BRANCH_DAYS.analyst.length);
  });
  it("completing everything leaves no current milestone and a full share", () => {
    const all = doneDays(sequenceFor("analyst").map((d) => d.id));
    const m = journeyMilestones("analyst", all);
    expect(m.every((x) => x.status === "completed")).toBe(true);
    expect(journeyShare(m)).toBe(1);
  });
  it("share counts days, 0 for nothing", () => {
    expect(journeyShare(journeyMilestones(undefined, { days: {} }))).toBe(0);
    expect(journeyShare([])).toBe(0);
    expect(journeyShare([{ done: 1, total: 4 }, { done: 3, total: 4 }])).toBe(0.5);
  });
  it("segments and status words: every status has words and a segment state", () => {
    expect(segmentAfter("completed")).toBe("done");
    expect(segmentAfter("current")).toBe("active");
    expect(segmentAfter("started")).toBe("active");
    expect(segmentAfter("upcoming")).toBe("future");
    expect(Object.values(STATUS_WORDS).every((w) => w.length > 3)).toBe(true);
  });
});
