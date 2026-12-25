/**
 * Resumable placement check (brief Phase E), UI: a reload or a browser restart offers Resume / Start over (confirmed), the restored
 * run keeps its answers, the open task's attempts and its assessment id, finishing twice or in two tabs saves one result and one
 * history row, a corrupted / outdated draft or blocked storage never breaks the check, and the learning invariants hold (no path
 * switch, no lesson completed, no XP, no active-day change). Item runners are doubles, as in sitePlacementUi.test.tsx.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getProgress, replaceProgress, setDailyPath } from "../site/lib/progress";
import { PLACEMENT_BLOCKS, PLACEMENT_DRAFT_KEY, PLACEMENT_KEY, placementOutcome, readPlacement, savePlacement } from "../site/lib/placement";
import { assessmentHistory } from "../site/lib/learning/assess";
import { computeLocal } from "../site/lib/gamification";
import { clearLearnerData } from "../site/lib/localData";
import { readDraft, type PlacementDraft } from "../site/components/placement/placementDraft";
import { loadExerciseIndex } from "../site/lib/pyExercises";
import type { QuestionSummary } from "../site/types";

const page = vi.hoisted(() => ({ value: { data: {} as Record<string, unknown>, params: {} as Record<string, string> } }));
vi.mock("../site/SiteApp", () => ({ usePage: () => page.value }));
vi.mock("../site/components/assess/AssessItems", () => {
  const Item = ({ onAttempt }: { onAttempt: (ok: boolean) => void }) => (
    <div><button type="button" onClick={() => onAttempt(true)}>Submit a right answer</button><button type="button" onClick={() => onAttempt(false)}>Submit a wrong answer</button></div>
  );
  return { SqlItem: Item, PyItem: Item };
});
import { DailyPage } from "../site/pages/DailyPages";
import { PlacementPage } from "../site/pages/PlacementPage";
import PlacementCheck from "../site/components/placement/PlacementCheck";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver ??= class { observe() {} disconnect() {} unobserve() {} };

const index = JSON.parse(readFileSync(join(__dirname, "../../public/data/index.json"), "utf8")) as QuestionSummary[];
let exercises: Awaited<ReturnType<typeof loadExerciseIndex>>;
beforeAll(async () => { exercises = await loadExerciseIndex(); });

const BASE = { version: 1, questions: {}, activeDays: ["2026-12-20", "2026-12-24"], cards: {}, migrations: ["q98-142-to-q147-191"] } as const;
beforeEach(() => {
  localStorage.clear();
  replaceProgress(structuredClone(BASE) as never);
  page.value = { data: { index, topics: [], exercises }, params: {} };
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const btn = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(btn(name));
const right = () => click("Submit a right answer");
const wrong = () => click("Submit a wrong answer");
const next = () => click("Next question");
const skip = () => click("Skip: I have not learned this yet");
const position = () => screen.getByTestId("placement-position").textContent;
const draftNow = (): PlacementDraft => { const r = readDraft(); if (r.kind !== "ok") throw new Error(`no draft: ${JSON.stringify(r)}`); return r.draft; };
const mount = () => render(<MemoryRouter><PlacementCheck /></MemoryRouter>);
/** A reload: the page goes away and comes back with the same storage. */
const reload = () => { cleanup(); return mount(); };
const assessOf = (sid: string) => (getProgress().events ?? []).filter((e) => e.t === "assess" && e.sid === sid);
const historyRows = (sid: string) => assessmentHistory(getProgress().events, 100).filter((r) => r.sid === sid);

describe("draft lifecycle", () => {
  it("new learner: start creates a versioned draft, each answer and move updates it, the result removes it", () => {
    mount();
    expect(localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    click("Start the check");
    const d0 = draftNow();
    expect(d0).toMatchObject({ v: 1, status: "in-progress", index: 0, outcomes: {}, open: { attempts: 0, passed: false, firstTry: null } });
    expect(d0.attemptId).toMatch(/^pl-[0-9a-z]+$/);
    expect(d0.items).toHaveLength(PLACEMENT_BLOCKS.length);
    expect(Date.parse(d0.startedAt)).not.toBeNaN();
    wrong();
    expect(draftNow().open).toMatchObject({ attempts: 1, passed: false, firstTry: false });
    next();
    expect(draftNow()).toMatchObject({ index: 1, outcomes: { "py-basics": "missed" } });
    for (let i = 1; i < PLACEMENT_BLOCKS.length; i++) skip();
    expect(draftNow()).toMatchObject({ index: PLACEMENT_BLOCKS.length, open: null });
    fireEvent.click(screen.getByText("Data Engineer path"));
    expect(draftNow().path).toBe("engineer");
    click("See my result");
    expect(screen.getByTestId("placement-result")).toBeInTheDocument();
    expect(localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    expect(readPlacement()?.sid).toBe(d0.attemptId);
  });

  it("refresh at the first question: Resume brings back question 1 of the same run", () => {
    mount();
    click("Start the check");
    const sid = draftNow().attemptId;
    reload();
    const panel = screen.getByTestId("placement-resume");
    expect(panel).toHaveTextContent("Question 1 of 7");
    expect(screen.queryByRole("button", { name: "Start the check" })).toBeNull(); // no silent restart
    click("Resume the check");
    expect(position()).toBe("Question 1 of 7");
    expect(draftNow().attemptId).toBe(sid);
  });

  it("refresh halfway: answers, the open task's attempts and the assessment id survive; the run finishes with one history row", () => {
    const before = computeLocal(getProgress());
    mount();
    click("Start the check");
    const sid = draftNow().attemptId;
    right(); next(); // Python basics: passed
    skip(); // Intermediate Python: skipped, nothing recorded
    wrong(); // SQL basics: one wrong submission, still open
    reload();
    expect(screen.getByTestId("placement-resume")).toHaveTextContent("Question 3 of 7, 2 answered or skipped");
    click("Resume the check");
    expect(position()).toBe("Question 3 of 7");
    expect(btn("Next question")).toBeEnabled(); // the earlier submission still counts
    expect(screen.getByText(/Not passed yet/)).toBeInTheDocument();
    right(); next(); // passed on the second try: a retry pass, not a first-try pass
    wrong(); next(); // Advanced SQL: missed
    skip(); skip(); // NumPy, pandas
    click("See my result");
    const rec = readPlacement()!;
    expect(rec.sid).toBe(sid);
    expect(rec.blocks).toEqual({ "py-basics": "passed", "py-more": "skipped", "sql-basics": "passed", "sql-advanced": "missed", numpy: "skipped", pandas: "skipped" });
    const ev = assessOf(sid);
    expect(ev).toHaveLength(3);
    expect(ev.find((e) => e.ref.startsWith("sql:") && e.kind === "retry-pass")?.n).toBe(2);
    expect(historyRows(sid)).toHaveLength(1);
    // Invariants: no lesson completed, no XP, no active day, no path chosen without an answer.
    const after = computeLocal(getProgress());
    expect(after.xp).toBe(before.xp);
    expect(getProgress().activeDays).toEqual(BASE.activeDays);
    expect(Object.values(getProgress().daily?.days ?? {}).some((d) => d.completedAt)).toBe(false);
    expect(getProgress().lessons ?? {}).toEqual({});
    expect(getProgress().daily?.path).toBeUndefined();
  });

  it("browser restart: storage copied into a fresh page still resumes, on the path question too", () => {
    mount();
    click("Start the check");
    for (let i = 0; i < PLACEMENT_BLOCKS.length; i++) skip();
    fireEvent.click(screen.getByText("Data Analyst path"));
    const snapshot = Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)!]));
    cleanup();
    localStorage.clear();
    for (const [k, v] of Object.entries(snapshot)) localStorage.setItem(k, v);
    mount();
    click("Resume the check");
    expect(position()).toBe("Question 7 of 7");
    expect(screen.getByRole("radio", { name: /Data Analyst path/ })).toBeChecked();
  });
});

describe("start over", () => {
  it("asks first; Keep my progress keeps the draft, Yes starts a new run with a new id", () => {
    mount();
    click("Start the check");
    skip(); skip();
    const old = draftNow();
    reload();
    click("Start over");
    const prompt = screen.getByText(/Start over\? The answers in this check so far will be discarded/);
    expect(prompt).toHaveFocus();
    click("Keep my progress");
    expect(draftNow()).toEqual(old);
    expect(btn("Resume the check")).toBeInTheDocument();
    click("Start over");
    vi.spyOn(Date, "now").mockReturnValue(Date.parse(old.startedAt) + 60_000);
    click("Yes, start over");
    expect(position()).toBe("Question 1 of 7");
    const fresh = draftNow();
    expect(fresh.attemptId).not.toBe(old.attemptId);
    expect(fresh.outcomes).toEqual({});
  });
});

describe("finishing once", () => {
  it("a double click on See my result saves one result", () => {
    mount();
    click("Start the check");
    right(); next();
    for (let i = 1; i < PLACEMENT_BLOCKS.length; i++) skip();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const see = btn("See my result");
    act(() => { see.click(); see.click(); });
    expect(setItem.mock.calls.filter(([k]) => k === PLACEMENT_KEY)).toHaveLength(1);
    expect(screen.getByTestId("placement-result")).toBeInTheDocument();
    expect(historyRows(readPlacement()!.sid)).toHaveLength(1);
  });

  it("two tabs on the same run: the second finish shows the saved result and adds no event or history row", () => {
    mount();
    click("Start the check");
    right(); next(); wrong();
    const sid = draftNow().attemptId;
    cleanup();
    // Two tabs open the page with the same draft.
    const a = render(<MemoryRouter><PlacementCheck /></MemoryRouter>);
    const b = render(<MemoryRouter><PlacementCheck /></MemoryRouter>);
    const inA = within(a.container), inB = within(b.container);
    for (const t of [inA, inB]) fireEvent.click(t.getByRole("button", { name: "Resume the check" }));
    for (const t of [inA, inB]) {
      fireEvent.click(t.getByRole("button", { name: "Next question" }));
      for (let i = 2; i < PLACEMENT_BLOCKS.length; i++) fireEvent.click(t.getByRole("button", { name: "Skip: I have not learned this yet" }));
    }
    fireEvent.click(inA.getByRole("button", { name: "See my result" }));
    const saved = localStorage.getItem(PLACEMENT_KEY);
    fireEvent.click(inB.getByRole("button", { name: "See my result" }));
    expect(localStorage.getItem(PLACEMENT_KEY)).toBe(saved);
    expect(inB.getByTestId("placement-result")).toBeInTheDocument();
    expect(assessOf(sid)).toHaveLength(2);
    expect(historyRows(sid)).toHaveLength(1);
    expect(localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
  });

  it("a reload while finishing (result saved, draft still there): no resume offer, the draft is dropped, the result stands", () => {
    mount();
    click("Start the check");
    for (let i = 0; i < PLACEMENT_BLOCKS.length; i++) skip();
    const d = draftNow();
    savePlacement(placementOutcome({}, { at: "2026-12-25T06:00:00.000Z", sid: d.attemptId }));
    reload();
    expect(screen.queryByTestId("placement-resume")).toBeNull();
    expect(btn("Retake the check")).toBeInTheDocument();
    expect(localStorage.getItem(PLACEMENT_DRAFT_KEY)).toBeNull();
    expect(readPlacement()?.sid).toBe(d.attemptId);
  });

  it("the completed result survives a reload", () => {
    mount();
    click("Start the check");
    right(); next();
    for (let i = 1; i < PLACEMENT_BLOCKS.length; i++) skip();
    click("See my result");
    const rec = readPlacement();
    reload();
    expect(screen.getByTestId("placement-previous")).toHaveTextContent(/start at Day \d+/);
    expect(readPlacement()).toEqual(rec);
  });
});

describe("path invariants", () => {
  it("an existing path is never overwritten, also after a resume", () => {
    act(() => setDailyPath("engineer"));
    mount();
    click("Start the check");
    skip();
    reload();
    click("Resume the check");
    for (let i = 1; i < PLACEMENT_BLOCKS.length; i++) skip();
    fireEvent.click(screen.getByText("Data Analyst path"));
    click("See my result");
    expect(screen.getByText(/your current path is unchanged/)).toBeInTheDocument();
    expect(getProgress().daily?.path).toBe("engineer");
  });

  it("a path is set only when none was chosen", () => {
    mount();
    click("Start the check");
    for (let i = 0; i < PLACEMENT_BLOCKS.length; i++) skip();
    fireEvent.click(screen.getByText("Data Analyst path"));
    click("See my result");
    expect(getProgress().daily?.path).toBe("analyst");
    expect(screen.getByText(/Your path is now/)).toBeInTheDocument();
  });
});

describe("damaged or missing storage", () => {
  it("a corrupted draft is ignored with a note; the check starts normally", () => {
    localStorage.setItem(PLACEMENT_DRAFT_KEY, "{\"v\":1,\"items\":[oops");
    mount();
    expect(screen.getByTestId("placement-draft-ignored")).toHaveTextContent("could not be read");
    click("Start the check");
    expect(position()).toBe("Question 1 of 7");
    expect(draftNow().index).toBe(0);
  });

  it("an outdated draft (older version) is ignored with a note", () => {
    localStorage.setItem(PLACEMENT_DRAFT_KEY, JSON.stringify({ v: 0, step: 3 }));
    mount();
    expect(screen.getByTestId("placement-draft-ignored")).toHaveTextContent("older version");
    expect(screen.queryByTestId("placement-resume")).toBeNull();
  });

  it("a draft naming a task that no longer exists is treated as outdated", () => {
    mount();
    click("Start the check");
    const d = draftNow();
    reload();
    cleanup();
    page.value = { data: { index: index.filter((q) => !d.items.some((it) => it.ref === `sql:${q.number}`)), topics: [], exercises }, params: {} };
    mount();
    expect(screen.getByTestId("placement-draft-ignored")).toHaveTextContent("older version");
  });

  it("storage blocked: the check still runs for this visit with a short note, and finishes", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("blocked", "SecurityError"); });
    mount();
    click("Start the check");
    expect(screen.getByTestId("placement-unsaved")).toHaveTextContent("not saved");
    for (let i = 0; i < PLACEMENT_BLOCKS.length; i++) skip();
    click("See my result");
    expect(screen.getByRole("heading", { name: "Recommended for you: Day 1" })).toBeInTheDocument();
  });

  it("account switch / sign-out cleanup removes the draft: the next learner sees no resume offer", () => {
    mount();
    click("Start the check");
    skip();
    cleanup();
    clearLearnerData(localStorage);
    mount();
    expect(screen.queryByTestId("placement-resume")).toBeNull();
    expect(btn("Start the check")).toBeInTheDocument();
  });
});

describe("keyboard and hydration", () => {
  it("focus moves to each question heading; Keep my progress returns focus to Start over", async () => {
    mount();
    click("Start the check");
    expect(screen.getByRole("heading", { name: "Python basics" })).toHaveFocus();
    reload();
    click("Start over");
    click("Keep my progress");
    await act(() => new Promise((r) => requestAnimationFrame(() => r(undefined))));
    expect(btn("Start over")).toHaveFocus();
    click("Resume the check");
    expect(screen.getByRole("heading", { name: "Python basics" })).toHaveFocus();
  });

  it("server render never shows the draft; /daily offers resume only after mount, and Ignore result keeps the draft", () => {
    mount();
    click("Start the check");
    skip();
    cleanup();
    expect(renderToString(<MemoryRouter><PlacementPage /></MemoryRouter>)).not.toContain("check in progress");
    expect(renderToString(<MemoryRouter><DailyPage /></MemoryRouter>)).not.toContain("placement-draft");
    render(<MemoryRouter><DailyPage /></MemoryRouter>);
    expect(screen.getByTestId("placement-draft")).toHaveTextContent("question 2 of 7");
    cleanup();
    savePlacement(placementOutcome({ "py-basics": "passed" }, { at: "2026-12-20T10:00:00.000Z", sid: "pl-older" }));
    render(<MemoryRouter><DailyPage /></MemoryRouter>);
    click("Ignore result");
    expect(readPlacement()).toBeNull();
    expect(draftNow().index).toBe(1);
  });
});

describe("result transparency", () => {
  it("says how many checks passed, which areas looked weak, what was not measured, that it is advice, and how to change path", () => {
    mount();
    click("Start the check");
    right(); next(); // Python basics passed
    wrong(); next(); // Intermediate Python missed
    for (let i = 2; i < PLACEMENT_BLOCKS.length; i++) skip();
    click("See my result");
    const why = screen.getByTestId("placement-why");
    expect(why).toHaveTextContent("You passed 1 of 6 checks, one short task per part: Python basics.");
    expect(why).toHaveTextContent("Looked weak: Intermediate Python.");
    expect(why).toHaveTextContent("Not measured: SQL basics, Advanced SQL, NumPy and pandas (skipped).");
    expect(why).toHaveTextContent(/Day \d+ is where .+ starts/);
    expect(screen.getByText(/This is advice, not a grade/)).toBeInTheDocument();
    expect(screen.getByText(/To change your path yourself/)).toBeInTheDocument();
  });
});
