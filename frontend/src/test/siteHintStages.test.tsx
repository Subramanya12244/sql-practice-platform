// Phase 5 progressive hints: the stage model, the reveal rules, recording (store + hint event), and both ladders rendered from it.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Question } from "../site/types";
import { HINT_STAGE_NAMES } from "../site/lib/learning/contract";
import {
  HELPED_MIN_LEVEL, HINT_RULES, hintsFor, isHelpedLevel, levelsAvailable, levelsOfStage, loadHintsFor, mayReveal, nextLevelAfter, openedHints, registerHints, stageLabel,
  stageOfLevel, stagedHints,
} from "../site/lib/learning/hintStages";
import { emitHintEvent, eventRefOf } from "../site/lib/learning/hintRecord";
import { allEvents } from "../site/lib/learning/events";
import { distributeHints } from "../site/workspace/sources";
import { levelOfAuthoredHint } from "../site/workspace/sources/hintMap";
import { sqlQuestionToExercise } from "../site/workspace/sources/sql";
import { createProgressPort, type ProgressDeps } from "../site/workspace/progressPort";
import { createDailyPort } from "../site/workspace/dailyPort";
import { HintLadder } from "../site/components/HintLadder";
import { ExerciseWorkspace } from "../site/workspace/ExerciseWorkspace";
import { createFakeAdapter } from "../site/workspace/fake/fakeAdapter";
import { setJsonFetcher } from "../site/lib/data";
import { getProgress, recordHint, resetProgress, setTutorSettings } from "../site/lib/progress";
import { activeTiming, noteHint, openSession } from "../site/lib/solveSessions";
import type { ExerciseDef } from "../site/workspace/types";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;

const ROOT = resolve(__dirname, "../..");
const q28 = Object.values(import.meta.glob<Question>("../../public/data/q/*.json", { eager: true, import: "default" })).find((q) => q.number === 28)!;
const SOL = "SELECT answer_marker_zq FROM t;";
const EX: ExerciseDef = {
  id: "py:demo-stage", domain: "python", source: { kind: "authored", id: "demo-stage" }, title: "Demo exercise", difficulty: "Easy", topic: "basics",
  statement: "Return the answer.", objectives: [], concepts: ["variables"], starterCode: "# start\n", validation: { kind: "python-stdout", expected: "1" },
  hints: [
    { level: 1, title: "Concept", body: "HINT-ONE concept" },
    { level: 2, title: "Approach", body: "HINT-TWO approach" },
    { level: 3, title: "Structure", body: "HINT-THREE structure" },
    { level: 4, title: "Detail", body: "HINT-FOUR detail" },
  ],
  solution: { code: SOL, explanation: "EXPLANATION-TEXT why it works" },
};

type Spy = ReturnType<typeof vi.fn>;
/** The hint events actually written to the progress log (lib/learning/events.ts), as { ref, lvl }. */
const hintEvents = () => allEvents().filter((e) => e.t === "hint").map((e) => ({ ref: e.ref, lvl: e.lvl }));
beforeEach(() => { localStorage.clear(); resetProgress(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("HINT.stage-map: five levels onto four stages", () => {
  it("maps 1,2,3,4,5 to stages 1,2,3,3,4 and is monotonic", () => {
    expect([1, 2, 3, 4, 5].map(stageOfLevel)).toEqual([1, 2, 3, 3, 4]);
    expect(HINT_RULES.stageOfLevel).toEqual({ 1: 1, 2: 2, 3: 3, 4: 3, 5: 4 });
    for (let l = 1; l < 5; l++) expect(stageOfLevel(l + 1)).toBeGreaterThanOrEqual(stageOfLevel(l));
  });
  it("clamps out-of-range and non-finite levels", () => {
    expect([0, -3, 9, NaN, 2.4].map(stageOfLevel)).toEqual([1, 1, 4, 1, 2]);
  });
  it("levelsOfStage partitions the five levels", () => {
    expect(([1, 2, 3, 4] as const).map(levelsOfStage)).toEqual([[1], [2], [3, 4], [5]]);
    expect(levelsOfStage(1).concat(levelsOfStage(2), levelsOfStage(3), levelsOfStage(4)).sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it("labels use the contract names", () => {
    expect(stageLabel(2)).toBe(`Stage 2 of 4 · ${HINT_STAGE_NAMES[2]}`);
    expect(stageLabel(4)).toContain(HINT_STAGE_NAMES[3]);
    expect(stageLabel(5)).toContain(HINT_STAGE_NAMES[4]);
  });
  it("one helped rule: from the approach (level 2) on, never for the concept alone", () => {
    expect(HELPED_MIN_LEVEL).toBe(2);
    expect([undefined, null, 0, 1, 2, 5].map(isHelpedLevel)).toEqual([false, false, false, false, true, true]);
  });
});

describe("HINT.reveal: one stage at a time, in order, solution last", () => {
  it("lists levels 1 to 4 with text, then the solution with its explanation", () => {
    const h = stagedHints(EX);
    expect(h.map((x) => [x.level, x.stage, x.kind])).toEqual([[1, 1, "text"], [2, 2, "text"], [3, 3, "text"], [4, 3, "text"], [5, 4, "solution"]]);
    expect(h[4]).toMatchObject({ text: SOL, explanation: "EXPLANATION-TEXT why it works" });
  });
  it("skips empty levels, has no solution entry without a solution, and keeps level 5 out of the hint list", () => {
    const ex = { hints: [EX.hints[0], { level: 2 as const, title: "", body: "  " }, EX.hints[3]], solution: undefined };
    expect(levelsAvailable(ex)).toEqual([1, 4]);
    expect(stagedHints({ hints: [], solution: { code: " ", explanation: "x" } })).toEqual([]);
  });
  it("offers only the next available level and never a skip", () => {
    const av = levelsAvailable(EX);
    expect([0, 1, 2, 3, 4, 5].map((c) => nextLevelAfter(av, c))).toEqual([1, 2, 3, 4, 5, null]);
    expect(mayReveal(av, 0, 5)).toBe(false);
    expect(mayReveal(av, 2, 4)).toBe(false);
    expect(mayReveal(av, 2, 3)).toBe(true);
    expect(mayReveal([1, 4, 5], 1, 4)).toBe(true);
  });
  it("opened hints never include the solution, whatever the level", () => {
    for (const c of [0, 1, 3, 4, 5, 9]) expect(openedHints(EX, c).map((h) => h.text)).not.toContain(SOL);
    expect(openedHints(EX, 0)).toEqual([]);
    expect(openedHints(EX, 3).map((h) => h.level)).toEqual([1, 2, 3]);
  });
});

describe("hintsFor(ref)", () => {
  it("answers from registered exercises and gives [] for an unknown ref", () => {
    expect(hintsFor("py:demo-stage")).toEqual([]);
    registerHints(EX);
    expect(hintsFor("py:demo-stage").map((h) => [h.stage, h.kind])).toEqual([[1, "text"], [2, "text"], [3, "text"], [3, "text"], [4, "solution"]]);
    expect(hintsFor("sql:nope")).toEqual([]);
  });
  it("loads a real SQL question by id, keeps its reference solution, and puts the reasoning at stage 4", async () => {
    setJsonFetcher(async (path) => JSON.parse(readFileSync(join(ROOT, "public", path), "utf8")));
    const id = `sql:${q28.slug}`;
    const list = await loadHintsFor(id);
    expect(list.at(-1)).toMatchObject({ stage: 4, kind: "solution", text: q28.solution });
    expect(list.at(-1)?.explanation).toContain(q28.why.trim().slice(0, 40));
    expect(hintsFor(id).length).toBe(list.length);
    expect(await loadHintsFor("sql:no-such-question-xyz")).toEqual([]);
  });
});

describe("levelOfAuthoredHint matches distributeHints", () => {
  it("for 1 to 6 authored hints the k-th hint is recorded at the level the ladder shows it", () => {
    for (let n = 1; n <= 6; n++) {
      const authored = Array.from({ length: n }, (_, i) => `hint number ${i + 1}`);
      const placed = new Map(distributeHints(authored).map((h) => [h.level, h.body]));
      for (let k = 1; k <= n; k++) {
        const level = levelOfAuthoredHint(k, n);
        expect(String(placed.get(level)), `n=${n} k=${k}`).toContain(`hint number ${k}`);
      }
    }
  });
});

describe("recording: store plus a hint event with the stage", () => {
  it("writes { t: hint, ref, lvl: stage } through appendEvent and nothing for an item with no ref", () => {
    emitHintEvent("py:a", 4);
    emitHintEvent("py:b", 5);
    emitHintEvent(null, 2);
    expect(hintEvents()).toEqual([{ ref: "py:a", lvl: 3 }, { ref: "py:b", lvl: 4 }]);
  });
  it("event refs use the progress key for SQL (number, not slug), py slug, and the Daily ref", () => {
    const sql = sqlQuestionToExercise(q28);
    expect(eventRefOf(sql)).toBe("sql:28");
    expect(eventRefOf({ source: { kind: "python-exercise", slug: "cart" } })).toBe("py:cart");
    expect(eventRefOf({ source: { kind: "daily", dayId: "d031", exerciseId: "g1" } })).toBe("daily:d031#g1");
    expect(eventRefOf({ source: { kind: "authored", id: "x" } })).toBeNull();
  });
  const deps = () => Object.fromEntries(["completeExercise", "markRevealed", "recordAttempt", "recordHint", "recordMistake", "recordSession", "updateDay", "recordPyAttempt", "noteAttempt", "noteExecution", "noteHint"].map((k) => [k, vi.fn()])) as unknown as { [K in keyof ProgressDeps]: Spy };
  it("workspace port, SQL: store gets (number, level, stage) and writes the one event; the port adds none", () => {
    const d = deps();
    createProgressPort(d as unknown as ProgressDeps).recordHint(sqlQuestionToExercise(q28), 3);
    expect(d.recordHint).toHaveBeenCalledWith(28, 3, 3);
    expect(hintEvents()).toEqual([]); // the mocked store wrote nothing, so the port itself did not
  });
  it("the real SQL store writes one hint event with the stage (level 4 is stage 3, level 5 is stage 4 and also a reveal)", () => {
    recordHint(28, 1, 1);
    recordHint(28, 4, 3);
    recordHint(28, 4, 3); // already open: nothing new
    recordHint(28, 5, 4);
    expect(hintEvents()).toEqual([{ ref: "sql:28", lvl: 1 }, { ref: "sql:28", lvl: 3 }, { ref: "sql:28", lvl: 4 }]);
    expect(getProgress().questions[28]).toMatchObject({ hintLevel: 5, revealed: true });
  });
  it("workspace port, Python: the session note is a LEVEL (as for SQL), the event the stage", () => {
    const d = deps();
    const py: ExerciseDef = { ...EX, source: { kind: "python-exercise", slug: "cart" } };
    createProgressPort(d as unknown as ProgressDeps).recordHint(py, 4);
    expect(d.noteHint).toHaveBeenCalledWith("py:cart", 4);
    expect(hintEvents()).toEqual([{ ref: "py:cart", lvl: 3 }]);
  });
  it("Daily port: stores nothing in Daily records, emits the event, still tells the host", () => {
    const onHint = vi.fn();
    const daily: ExerciseDef = { ...EX, source: { kind: "daily", dayId: "d031", exerciseId: "g1" } };
    createDailyPort({ onHint }).recordHint(daily, 2);
    expect(onHint).toHaveBeenCalledWith(daily, 2);
    expect(hintEvents()).toEqual([{ ref: "daily:d031#g1", lvl: 2 }]);
    expect(getProgress().daily ?? {}).toEqual({});
    createDailyPort({ onHint }).recordHint(EX, 2);
    expect(hintEvents().length).toBe(1);
  });
  it("SolveSession.hints is the highest level and never decreases", () => {
    openSession({ kind: "python", ref: "py:cart", difficulty: "Easy", topic: "fundamentals" });
    noteHint("py:cart", 2);
    noteHint("py:cart", 4);
    noteHint("py:cart", 3);
    expect(activeTiming("py:cart")?.hints).toBe(4);
  });
});

const view = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);
/** HintLadder loads enrichment after mount; wait for that so no update lands outside act. */
const viewLadder = async (ui: React.ReactElement) => { await act(async () => { view(ui); }); };

describe("legacy HintLadder is a thin view over the stage model", () => {
  it("shows nothing until asked, then one stage per click in ladder order, and records each reveal", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const ex = sqlQuestionToExercise(q28);
    await viewLadder(<HintLadder q={q28} />);
    expect(document.body.textContent).not.toMatch(/Stage \d of 4/);
    expect(document.body.textContent).not.toContain("LEFT JOIN customers"); // approach and solution text are not in the page
    const seen: number[] = [];
    for (const level of [1, 2, 3, 4]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`Show level ${level}:`) }));
      seen.push(level);
      expect(document.querySelectorAll("li[data-level]").length).toBe(seen.length);
      expect(getProgress().questions[28]?.hintLevel).toBe(level);
      expect(screen.queryByText("Why it works")).toBeNull(); // the solution and its explanation are stage 4 only
    }
    expect([...document.querySelectorAll("li[data-level]")].map((li) => li.getAttribute("data-stage"))).toEqual(["1", "2", "3", "3"]);
    expect(hintEvents().map((e) => e.lvl)).toEqual([1, 2, 3]); // levels 3 and 4 are both stage 3: the log dedupes the repeat within its window
    expect(getProgress().questions[28]?.hintLevel).toBe(4); // the store still keeps the exact level
    expect(document.body.textContent).not.toContain(ex.solution!.code.slice(0, 40));
    expect(getProgress().questions[28]?.revealed).toBeFalsy();
  });

  it("stage 4 needs its own explicit action; declining the confirm keeps the solution hidden and records nothing", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await viewLadder(<HintLadder q={q28} />);
    for (const level of [1, 2, 3, 4]) fireEvent.click(screen.getByRole("button", { name: new RegExp(`Show level ${level}:`) }));
    const before = hintEvents().length;
    fireEvent.click(screen.getByRole("button", { name: /Show level 5:/ }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Why it works")).toBeNull();
    expect(getProgress().questions[28]?.hintLevel).toBe(4);
    expect(hintEvents().length).toBe(before);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: /Show level 5:/ }));
    expect(screen.getByText("Why it works")).toBeInTheDocument();
    expect(document.body.textContent).toContain("IS NULL");
    expect(getProgress().questions[28]).toMatchObject({ hintLevel: 5, revealed: true });
    expect(hintEvents().at(-1)).toEqual({ ref: "sql:28", lvl: 4 });
    expect(allEvents().some((e) => e.t === "reveal" && e.ref === "sql:28")).toBe(true);
    expect(screen.queryByRole("button", { name: /Show level/ })).toBeNull();
  });

  it("level 2 is helped (assisted solve), level 1 is not", async () => {
    await viewLadder(<HintLadder q={q28} />);
    fireEvent.click(screen.getByRole("button", { name: /Show level 1:/ }));
    expect(isHelpedLevel(getProgress().questions[28]?.hintLevel)).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Show level 2:/ }));
    expect(isHelpedLevel(getProgress().questions[28]?.hintLevel)).toBe(true);
  });

  it("respects the tutor's maximum level", async () => {
    setTutorSettings({ maxLevel: 2, confirmSolution: true });
    await viewLadder(<HintLadder q={q28} />);
    fireEvent.click(screen.getByRole("button", { name: /Show level 1:/ }));
    fireEvent.click(screen.getByRole("button", { name: /Show level 2:/ }));
    expect(screen.queryByRole("button", { name: /Show level/ })).toBeNull();
    expect(screen.getByText(/stop at level 2/)).toBeInTheDocument();
  });
});

describe("workspace ladder renders the same stages", () => {
  it("labels each opened hint with its stage, shows the solution and the explanation together at stage 4, once", () => {
    view(<ExerciseWorkspace exercise={EX} adapter={createFakeAdapter({ capabilities: ["run", "submit"] })} layout="stack" editor="plain" progress={null} />);
    const b = screen.queryByRole("button", { name: "Expand Explanation" });
    if (b) fireEvent.click(b);
    for (const [n, label] of [[1, "Stage 1 of 4"], [2, "Stage 2 of 4"], [3, "Stage 3 of 4"], [4, "Stage 3 of 4"]] as const) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`Show level ${n}`) }));
      expect(screen.getAllByText(new RegExp(`${label} \\u00b7 .* \\(level ${n}\\)`)).length).toBe(1);
    }
    expect(screen.queryByText("EXPLANATION-TEXT why it works")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show the full solution" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, show the solution" }));
    expect(screen.getAllByText(/Stage 4 of 4 · Solution and explanation/).length).toBe(1);
    expect(screen.getAllByText("EXPLANATION-TEXT why it works").length).toBe(1);
  });
});

describe("one source of truth", () => {
  it("neither ladder defines its own level-to-stage table", () => {
    const read = (p: string) => readFileSync(resolve(ROOT, "src/site", p), "utf8");
    for (const f of ["components/HintLadder.tsx", "workspace/hints.ts", "workspace/panels/ExplanationPanel.tsx"]) expect(read(f), f).not.toMatch(/\[1,\s*2,\s*3,\s*3,\s*4\]|stageOfLevel:\s*\{/);
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
    const owners = files(resolve(ROOT, "src/site")).filter((f) => /HINT_RULES\s*=/.test(readFileSync(f, "utf8")));
    expect(owners.map((f) => f.replace(ROOT, ""))).toEqual(["/src/site/lib/learning/hintStages.ts"]);
  });
});
