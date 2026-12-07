// Phase 6 stage 5: lab evidence reaches the Phase 5 learner model through the existing functions (signals, mastery, notebook,
// recommendations) and the dashboard group. Real modules throughout; only the progress store is reset between tests.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import indexJson from "../../public/data/index.json";
import type { AttemptEvent } from "../site/lib/learning/contract";
import type { QuestionSummary } from "../site/types";
import type { Mistake } from "../site/lib/mistakes";
import { buildNotebook, reviewTopicOf } from "../site/lib/mistakes";
import { signalsOf, topicSignals, type SignalInputs } from "../site/lib/learning/signals";
import { masteryModel } from "../site/lib/learning/masteryModel";
import { recommend } from "../site/lib/learning/recommend";
import { LAB_TOPIC_IDS, catalogue } from "../site/lib/learning/topics";
import { LAB_ITEMS } from "../site/lib/lab/items";
import { labItemPath, labRefFallbackTitle } from "../site/lib/lab/refs";
import { recordItem, recordProjectCheck } from "../site/lib/lab/record";
import { labActivity } from "../site/lib/lab/activity";
import { getProgress, resetProgress, setMistakeUnderstood, recordMistake, type Progress } from "../site/lib/progress";
import { LabGroup } from "../site/components/dash/LearnerSheets";

const index = indexJson as unknown as QuestionSummary[];
const DEBUG = "debug:sql-region-order-count"; // sql:aggregations, Medium
const CASE = "case:sales-top-products#revenue-by-category"; // sql:aggregations, Easy
const WINDOW_CASE = "case:sales-monthly-revenue#year-to-date"; // sql:window-business, Hard
const PY_DEBUG = "debug:py-swallowed-load-errors"; // python:pipeline-design

let n = 0;
const ev = (ref: string, t: AttemptEvent["t"], at: string, extra: Partial<AttemptEvent> = {}): AttemptEvent => ({ id: `e${n++}`, at, ref, t, ...extra });
const att = (ref: string, ok: boolean, at: string) => ev(ref, "attempt", at, { ok });
const progressWith = (events: AttemptEvent[], mistakes: Record<string, Mistake> = {}): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, events, mistakes });
const inputs = (p: Progress): SignalInputs => ({ index, exercises: [], progress: p, pyStats: {}, sessions: [], now: new Date("2026-12-05T12:00:00Z") });
const sig = (p: Progress, topic: string) => signalsOf(topicSignals(inputs(p)), topic)!;
const phase5Items = (topic: string) => index.filter((q) => `sql:${q.topic}` === topic).length;

beforeEach(() => { localStorage.clear(); resetProgress(); });

describe("catalogue", () => {
  it("without the lab argument it is the Phase 5 catalogue; with it, the lab items are appended", () => {
    const EX: never[] = [];
    const base = catalogue(index, EX);
    expect(base.some((x) => /^(case|debug|pipe|cap):/.test(x.ref))).toBe(false);
    const withLab = catalogue(index, EX, LAB_ITEMS);
    expect(withLab.length).toBe(base.length + LAB_ITEMS.length);
    expect(withLab.slice(0, base.length)).toEqual(base);
    expect(catalogue(index, EX)).toBe(base); // the memo still gives Phase 5 callers the Phase 5 list, without a rebuild
  });
});

describe("signals from lab attempt events (S13)", () => {
  it("no lab evidence: a Phase 5 topic has exactly its Phase 5 items; a lab topic counts all its lab items", () => {
    const s = sig(progressWith([]), "sql:aggregations");
    expect(s.items).toBe(phase5Items("sql:aggregations"));
    expect([s.attempts, s.solved, s.attempted]).toEqual([0, 0, 0]);
    expect(sig(progressWith([]), "sql:window-business").items).toBe(1);
    expect(sig(progressWith([]), "sql:validation").items).toBe(12);
    expect(sig(progressWith([]), "sql:etl").items).toBe(36);
    expect(sig(progressWith([]), "python:pipeline-design").items).toBe(1);
  });

  it("pass fixture: fail then pass without help is an independent solve; the item joins its topic", () => {
    const s = sig(progressWith([att(DEBUG, false, "2026-12-05T10:00:00Z"), att(DEBUG, true, "2026-12-05T10:05:00Z")]), "sql:aggregations");
    expect(s.items).toBe(phase5Items("sql:aggregations") + 1);
    expect(s.solvedByDifficulty.Medium).toBe(1);
    expect([s.attempts, s.incorrect, s.attempted, s.solved, s.independentSolves, s.assistedSolves]).toEqual([2, 1, 1, 1, 1, 0]);
    expect(s.lastAt).toBe("2026-12-05T10:05:00Z");
  });

  it("assisted fixture: the reference (stage 4) or a stage 2 hint before the pass makes it assisted; a hint after the pass does not", () => {
    const stage4 = sig(progressWith([ev(CASE, "hint", "2026-12-05T10:00:00Z", { lvl: 4 }), att(CASE, true, "2026-12-05T10:01:00Z")]), "sql:aggregations");
    expect([stage4.solved, stage4.assistedSolves, stage4.independentSolves, stage4.hintsUsed]).toEqual([1, 1, 0, 1]);
    const stage2 = sig(progressWith([ev(CASE, "hint", "2026-12-05T10:00:00Z", { lvl: 2 }), att(CASE, true, "2026-12-05T10:01:00Z")]), "sql:aggregations");
    expect([stage2.assistedSolves, stage2.independentSolves]).toEqual([1, 0]);
    const stage1 = sig(progressWith([ev(CASE, "hint", "2026-12-05T10:00:00Z", { lvl: 1 }), att(CASE, true, "2026-12-05T10:01:00Z")]), "sql:aggregations");
    expect([stage1.assistedSolves, stage1.independentSolves]).toEqual([0, 1]);
    const after = sig(progressWith([att(CASE, true, "2026-12-05T10:00:00Z"), ev(CASE, "hint", "2026-12-05T10:02:00Z", { lvl: 4 })]), "sql:aggregations");
    expect([after.assistedSolves, after.independentSolves]).toEqual([0, 1]);
  });

  it("fail fixture: failed attempts only are attempts and incorrect, never a solve", () => {
    const s = sig(progressWith([att(WINDOW_CASE, false, "2026-12-05T10:00:00Z"), att(WINDOW_CASE, false, "2026-12-05T10:01:00Z"), att(WINDOW_CASE, false, "2026-12-05T10:02:00Z")]), "sql:window-business");
    expect([s.items, s.attempted, s.solved, s.attempts, s.incorrect, s.recentSuccess]).toEqual([1, 1, 0, 3, 3, 0]);
  });

  it("three passes in a row solve the item once and set recent success; more than two attempts before the pass is not independent", () => {
    const s = sig(progressWith([att(PY_DEBUG, false, "2026-12-05T10:00:00Z"), att(PY_DEBUG, false, "2026-12-05T10:01:00Z"), att(PY_DEBUG, true, "2026-12-05T10:02:00Z")]), "python:pipeline-design");
    expect([s.solved, s.independentSolves, s.assistedSolves]).toEqual([1, 0, 0]);
  });

  it("a runtime failure is never written, so it never reaches the signals", () => {
    const stored = recordItem(DEBUG, { stage: "analyse", status: "failed", output: null, error: { phase: "runtime", message: "PGlite did not start" }, durationMs: 10, rows: null, report: null });
    expect(stored).toBe(false);
    expect(getProgress().events ?? []).toEqual([]);
    const ok = recordItem(DEBUG, { stage: "analyse", status: "passed", output: null, error: null, durationMs: 1200, rows: 4, report: null });
    expect(ok).toBe(true);
    expect(sig(getProgress(), "sql:aggregations").solved).toBe(1);
  });

  it("mastery reads the lab evidence: a lab topic with an independent Hard solve is no longer not-started", () => {
    const p = progressWith([att(WINDOW_CASE, true, "2026-12-05T10:00:00Z")]);
    const m = masteryModel(inputs(p)).find((x) => x.topic === "sql:window-business")!;
    expect(m.state).not.toBe("not-started");
    expect(masteryModel(inputs(progressWith([]))).find((x) => x.topic === "sql:window-business")!.state).toBe("not-started");
  });

  it("the Notebook count stands for failures whose events were pruned", () => {
    const m: Mistake = { ref: DEBUG, kind: "sql", topic: "sql:aggregations", categories: { aggregation: 3 }, count: 3, runErrors: 0, firstAt: "2026-07-01T00:00:00Z", lastAt: "2026-07-02T00:00:00Z" };
    const s = sig(progressWith([], { [DEBUG]: m }), "sql:aggregations");
    expect([s.attempted, s.attempts, s.incorrect, s.solved]).toEqual([1, 3, 3, 0]);
  });
});

describe("capstone checks (cap: refs)", () => {
  it("a project task check writes one attempt event; a Python start failure or Stop writes nothing", () => {
    expect(recordProjectCheck("capstone-retail-analytics", "extract-order-lines", { ok: false, message: "Row count differs", phase: "load" })).toBe(false);
    expect(recordProjectCheck("capstone-retail-analytics", "extract-order-lines", { ok: false, message: "Row count differs" })).toBe(true);
    expect(recordProjectCheck("capstone-retail-analytics", "extract-order-lines", { ok: true, message: "Check passed.", ms: 2400 })).toBe(true);
    const evs = (getProgress().events ?? []).filter((e) => e.ref === "cap:capstone-retail-analytics#extract-order-lines");
    expect(evs.map((e) => [e.t, e.ok])).toEqual([["attempt", false], ["attempt", true]]);
    expect(evs[1].sec).toBe(2);
    const s = sig(getProgress(), "sql:etl");
    expect([s.solved, s.attempts, s.independentSolves]).toEqual([1, 2, 1]);
  });
});

describe("Mistake Notebook rows for lab items", () => {
  const debugMistake: Mistake = { ref: DEBUG, kind: "sql", topic: "sql:aggregations", categories: { aggregation: 2 }, count: 2, runErrors: 0, firstAt: "2026-12-05T10:00:00Z", lastAt: "2026-12-05T10:05:00Z" };
  const caseMistake: Mistake = { ref: CASE, kind: "sql", topic: "sql:aggregations", categories: { aggregation: 1 }, count: 1, runErrors: 0, firstAt: "2026-12-05T09:00:00Z", lastAt: "2026-12-05T09:00:00Z", solved: "2026-12-05T09:10:00Z" };
  const pyMistake: Mistake = { ref: PY_DEBUG, kind: "python", topic: "python:pipeline-design", categories: { exceptions: 1 }, count: 1, runErrors: 0, firstAt: "2026-12-05T08:00:00Z", lastAt: "2026-12-05T08:00:00Z" };
  const p = progressWith([], { [DEBUG]: debugMistake, [CASE]: caseMistake, [PY_DEBUG]: pyMistake });

  it("lists debug and case refs with the catalogue title, difficulty and a link back to the lab page", () => {
    const rows = buildNotebook({ index, exercises: [], progress: p, pyStats: {}, lab: LAB_ITEMS });
    const d = rows.find((r) => r.ref === DEBUG)!;
    expect(d).toMatchObject({ title: "Every region has too many orders", path: "/lab/debug/sql-region-order-count", difficulty: "Medium", topic: "aggregations", topicLabel: "Aggregations", status: "open", count: 2 });
    expect(rows.find((r) => r.ref === CASE)).toMatchObject({ path: "/lab/cases/sales-top-products", difficulty: "Easy", status: "solved" });
    // The SQL row files under the same slug as the questions, so "Revise this topic" opens sql:aggregations.
    expect(reviewTopicOf(d)).toBe("sql:aggregations");
    // A lab topic has no revision items: no "Revise this topic" link.
    expect(reviewTopicOf(rows.find((r) => r.ref === PY_DEBUG)!)).toBeNull();
  });

  it("without the catalogue the rows still appear, titled from the ref", () => {
    const rows = buildNotebook({ index, exercises: [], progress: p, pyStats: {} });
    expect(rows.find((r) => r.ref === DEBUG)).toMatchObject({ title: labRefFallbackTitle(DEBUG), path: labItemPath(DEBUG), difficulty: "Lab" });
  });

  it("repeated lab mistakes count in the topic's repeated mistakes (S7)", () => {
    const more: Mistake = { ...debugMistake, ref: "debug:sql-paid-revenue", categories: { aggregation: 1 }, count: 1 };
    const s = sig(progressWith([], { [DEBUG]: debugMistake, ["debug:sql-paid-revenue"]: more }), "sql:aggregations");
    expect(s.repeatedMistakes).toEqual([{ kind: "aggregation", count: 3 }]);
  });

  it("'I understand this now' on a lab row flags the mistake but writes no revision schedule", () => {
    recordMistake({ ref: DEBUG, kind: "sql", topic: "sql:aggregations", category: "aggregation", graded: true });
    setMistakeUnderstood(DEBUG, true);
    expect(getProgress().mistakes?.[DEBUG]?.understood).toBeTruthy();
    expect(getProgress().revision?.[DEBUG]).toBeUndefined();
  });
});

describe("recommendations", () => {
  it("an unresolved lab mistake gives a retry that links back to the lab page", () => {
    const p = progressWith([], { [DEBUG]: { ref: DEBUG, kind: "sql", topic: "sql:aggregations", categories: { aggregation: 2 }, count: 2, runErrors: 0, firstAt: "2026-12-04T10:00:00Z", lastAt: "2026-12-04T10:05:00Z" } });
    const models = masteryModel(inputs(p));
    const recs = recommend({ models, due: [], progress: p, limit: 20, now: new Date("2026-12-05T12:00:00Z"), index, exercises: [] });
    const r = recs.find((x) => x.rule === "retry.unresolved" && x.ref === DEBUG);
    expect(r).toMatchObject({ to: "/lab/debug/sql-region-order-count", title: "Retry Every region has too many orders", topic: "sql:aggregations" });
  });

  it("a lab topic links to the lab, never to /topics or /practice/python", () => {
    const evs = [0, 1, 2, 3, 4, 5].map((i) => att(WINDOW_CASE, false, `2026-12-05T10:0${i}:00Z`));
    const p = progressWith(evs);
    const recs = recommend({ models: masteryModel(inputs(p)), due: [], progress: p, limit: 20, now: new Date("2026-12-05T12:00:00Z"), index, exercises: [] });
    const lab = recs.filter((r) => LAB_TOPIC_IDS.includes(r.topic));
    expect(lab.length).toBeGreaterThan(0);
    for (const r of lab) expect(r.to.startsWith("/lab/")).toBe(true);
  });
});

describe("dashboard lab group", () => {
  const events = [
    att(CASE, true, "2026-12-05T10:00:00Z"),
    ev(WINDOW_CASE, "hint", "2026-12-05T10:01:00Z", { lvl: 4 }), att(WINDOW_CASE, true, "2026-12-05T10:02:00Z"),
    att(DEBUG, false, "2026-12-05T10:03:00Z"),
    att("pipe:orders#transform", true, "2026-12-05T10:04:00Z"), att("pipe:orders#extract", true, "2026-12-05T10:04:00Z"),
  ];

  it("labActivity counts passes from the event log, with help and open attempts, totals from the catalogue", () => {
    const lines = labActivity(events, LAB_ITEMS, { completed: 1, inProgress: 2 });
    expect(lines.map((l) => [l.label, l.done, l.total, l.assisted, l.open])).toEqual([
      ["lab.cases", 2, 60, 1, 0], ["lab.debug", 0, 30, 0, 1], ["lab.pipeline", 1, 6, 0, 0], ["lab.capstones", 1, 6, 0, 2],
    ]);
  });

  it("renders the lines after the catalogue chunk loads", async () => {
    render(<MemoryRouter><LabGroup events={events} activity={{ current: [], completed: [], total: 18 }} /></MemoryRouter>);
    expect(await screen.findByTestId("dash-lab-cases")).toHaveTextContent("2 of 60");
    expect(screen.getByTestId("dash-lab-debug")).toHaveTextContent("0 of 30");
    expect(screen.getByTestId("dash-lab-capstones")).toHaveTextContent("0 of 6");
    expect(screen.getByText(/2 passed a check, 1 of them with help/)).toBeInTheDocument();
  });
});

describe("navigation", () => {
  it("the four lab pages are in the Labs group, and their detail pages crumb back to them", async () => {
    const { NAV_GROUPS, activeGroup, breadcrumbFor } = await import("../site/lib/navigation");
    const labs = NAV_GROUPS.find((g) => g.id === "labs")!.items!.map((i) => i.to);
    expect(labs.slice(0, 4)).toEqual(["/datasets", "/lab/cases", "/lab/debug", "/lab/pipeline"]);
    expect(activeGroup("/lab/cases/sales-top-products")).toBe("labs");
    expect(activeGroup("/datasets/sales")).toBe("labs");
    // B stage 2 guest edit: the group crumb now links to the Labs index (/lab, D13).
    expect(breadcrumbFor("/lab/debug/sql-region-order-count")).toEqual([{ label: "Labs", to: "/lab" }, { label: "Debugging challenges", to: "/lab/debug" }]);
    expect(breadcrumbFor("/lab/pipeline")).toEqual([{ label: "Labs", to: "/lab" }, { label: "Pipeline playground" }]);
  });
});
