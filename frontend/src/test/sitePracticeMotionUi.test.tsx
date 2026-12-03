// Practice motion (Phase 4, agent P): the question list grid, the verdict and arrival wrappers, the python result rows, the
// reserved editor space and the safety rules (no GSAP import, server HTML final, reduced motion static, touch inert).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuestionSummary } from "../site/types";
import { PracticeQuestionRow, QuestionGrid, TopicProgress } from "../site/components/practice-motion/QuestionListMotion";
import { ResultArrival, VerdictFlash } from "../site/components/practice-motion/SqlRunFx";
import { PyGotRows, PyTestResult } from "../site/components/practice-motion/PyResult";
import { EditorSkeleton } from "../site/components/practice-motion/EditorSkeleton";
import { TimerSlot } from "../site/components/practice-motion/TimerSlot";
import { useBecameTrue } from "../site/components/practice-motion/useBecameTrue";
import { markHeavyWork, resetHeavyWork } from "../site/lib/anim/heavyWork";
import { SEEN_SOLVED_KEY } from "../site/components/practice-motion/logic";
import { writeMotionPref } from "../site/lib/visual/motion";
import { recordAttempt } from "../site/lib/progress";

class TestPointerEvent extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: MouseEventInit & { pointerType?: string } = {}) { super(type, init); this.pointerType = init.pointerType ?? "mouse"; }
}
beforeAll(() => { (window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent; });
beforeEach(() => {
  localStorage.clear();
  resetHeavyWork();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

const q = (n: number): QuestionSummary => ({ number: n, slug: `q${n}-x`, title: `Question ${n}`, topic: "t", topicLabel: "Topic", difficulty: "Easy", concepts: [], hadMistakes: false, watchOutFor: "", takeaway: "", problemShort: "Short text" });
const wrap = (ui: React.ReactElement) => <MemoryRouter>{ui}</MemoryRouter>;

describe("PracticeQuestionRow (a ruled ledger row, Phase 4B)", () => {
  it("is a real link with the same content, a written solved state and no hidden content", () => {
    const html = renderToString(wrap(<PracticeQuestionRow q={q(7)} solved />));
    expect(html).toContain('href="/questions/q7-x"');
    expect(html).toContain("Question 7");
    expect(html).toContain("Short text");
    expect(html).toContain('aria-label="Solved"');
    expect(html).toContain('data-solved="true"');
    expect(html).not.toContain("data-fresh");
    expect(html).not.toMatch(/opacity:\s*0(?![.\d])|visibility:\s*hidden|display:\s*none/);
  });
  it("an unsolved row has no stamp; every row shows its number, concept in mono and difficulty as a glyph with the word", () => {
    const html = renderToString(wrap(<PracticeQuestionRow q={{ ...q(8), concepts: ["GROUP BY", "HAVING"], difficulty: "Medium" }} />));
    expect(html).not.toContain("Solved");
    expect(html).not.toContain("solved-stamp");
    expect(html).toContain("GROUP BY · HAVING");
    expect(html).toContain(">08<");
    expect(html).toContain("Medium"); // the word, not only bars
    expect(html).toContain('data-on="2"'); // two of three bars
  });
  it("a solved row carries the ember stamp as an image named Solved, never colour alone", () => {
    const html = renderToString(wrap(<PracticeQuestionRow q={q(9)} solved />));
    expect(html).toContain('data-testid="solved-stamp"');
    expect(html).toContain('role="img"');
  });
  it("marks a fresh solve for the one-shot animation only when told to", () => {
    const { container } = render(wrap(<PracticeQuestionRow q={q(9)} solved fresh />));
    expect(container.querySelector("[data-qcard]")).toHaveAttribute("data-fresh", "true");
  });
});

describe("QuestionGrid: one delegated pointer handler for all cards", () => {
  const grid = (n = 150) => render(wrap(<QuestionGrid>{() => <div>{Array.from({ length: n }, (_, i) => <PracticeQuestionRow key={i} q={q(i + 1)} />)}</div>}</QuestionGrid>));
  const move = (el: Element, type = "mouse") => fireEvent.pointerMove(el, { pointerType: type, clientX: 40, clientY: 10 });

  it("with 150 cards only the grid listens (no listener is added per card)", async () => {
    const add = vi.spyOn(HTMLElement.prototype, "addEventListener");
    grid();
    await act(async () => {});
    const onCards = add.mock.instances.filter((el) => (el as unknown as HTMLElement).hasAttribute?.("data-qcard"));
    expect(onCards).toHaveLength(0);
    const pm = add.mock.calls.map((c, i) => [c[0], add.mock.instances[i] as unknown as HTMLElement] as const).filter(([t]) => t === "pointermove");
    expect(pm.filter(([, el]) => el.classList?.contains("pm-grid"))).toHaveLength(1);
    expect(pm.filter(([, el]) => el.hasAttribute?.("data-qcard"))).toHaveLength(0);
  });
  it("mouse over a row marks it (data-pm) and leaving clears it; no tilt variables are written any more", async () => {
    const { container } = grid(5);
    await act(async () => {});
    expect(container.querySelector(".pm-grid")).toHaveAttribute("data-depth", "on");
    const card = container.querySelector("[data-qcard='2']") as HTMLElement;
    await act(async () => { move(card); });
    expect(card.dataset.pm).toBe("pointer");
    expect(card.getAttribute("style") ?? "").not.toContain("--pm-r");
    fireEvent.pointerLeave(container.querySelector(".pm-grid")!);
    expect(card.dataset.pm).toBe("idle");
  });
  it("touch and pen never mark a row", async () => {
    const { container } = grid(3);
    await act(async () => {});
    const card = container.querySelector("[data-qcard='1']") as HTMLElement;
    move(card, "touch");
    move(card, "pen");
    expect(card.dataset.pm).toBe("idle");
  });
  it("while a query or Python run is busy the pointer does nothing", async () => {
    const { container } = grid(3);
    await act(async () => {});
    markHeavyWork("sql-run", true);
    const card = container.querySelector("[data-qcard='1']") as HTMLElement;
    move(card);
    expect(card.dataset.pm).toBe("idle");
  });
  it("reduced motion (in-app switch): depth stays off", async () => {
    writeMotionPref("reduce");
    const { container } = grid(3);
    await act(async () => {});
    expect(container.querySelector(".pm-grid")).not.toHaveAttribute("data-depth");
    const card = container.querySelector("[data-qcard='1']") as HTMLElement;
    move(card);
    expect(card.dataset.pm).toBe("idle");
  });
  it("keyboard focus needs no JavaScript state: the row is a link in tab order and the focus look is CSS (underline and the 2 px rule)", () => {
    const css = readFileSync(join(__dirname, "..", "site", "components", "practice-motion", "practiceMotion.css"), "utf8");
    expect(css).toMatch(/\.pq-row:focus-visible \.pq-title\s*{[^}]*text-decoration:\s*underline/);
    expect(css).toMatch(/\.pq-row:focus-visible::before\s*{\s*transform:\s*scaleY\(1\)/);
    const { container } = grid(2);
    expect((container.querySelector("[data-qcard]") as HTMLAnchorElement).tabIndex).toBe(0);
  });
});

describe("QuestionGrid: newly solved questions", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("a question solved since the list was last shown is reported once; the first visit celebrates nothing", async () => {
    const seen: number[][] = [];
    const ui = (<QuestionGrid onFresh={(n) => seen.push(n)}>{(fresh) => <div>{[1, 2, 3].map((n) => <PracticeQuestionRow key={n} q={q(n)} fresh={fresh.has(n)} />)}</div>}</QuestionGrid>);
    // First visit: nothing stored, nothing celebrated.
    recordAttempt(1, "select 1", true);
    const first = render(wrap(ui));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(seen).toEqual([]);
    expect(JSON.parse(localStorage.getItem(SEEN_SOLVED_KEY)!)).toEqual([1]);
    first.unmount();
    // Later: question 3 was solved in between.
    recordAttempt(3, "select 3", true);
    const second = render(wrap(ui));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(seen).toEqual([[3]]);
    expect(second.container.querySelector("[data-qcard='3']")).toHaveAttribute("data-fresh", "true");
    expect(second.container.querySelector("[data-qcard='1']")).not.toHaveAttribute("data-fresh");
    second.unmount();
    // Visiting again celebrates nothing new.
    render(wrap(ui));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(seen).toEqual([[3]]);
  });
});

describe("TopicProgress", () => {
  it("is final in the server HTML (the fill is the real fraction, nothing is empty or hidden before JavaScript)", () => {
    const html = renderToString(<TopicProgress done={3} total={12} />);
    expect(html).toContain("3/12 solved");
    expect(html).toContain("--pm-p:0.25");
    expect(html).toContain('aria-valuenow="3"');
    expect(html).not.toContain("data-seen");
  });
});

describe("VerdictFlash and ResultArrival", () => {
  it("render nothing animated on the first render or for a nonce of 0", () => {
    const flash = render(<VerdictFlash kind="ok" nonce={0} />);
    expect(flash.container.querySelector(".pm-flash")).toBeNull();
    const arr = render(<ResultArrival nonce={0} kind="ok"><p>rows</p></ResultArrival>);
    expect(arr.container.querySelector(".pm-ab")).toBeNull();
    expect(screen.getByText("rows")).toBeInTheDocument();
  });
  it("a new verdict plays once; the same verdict again replays through a new element", async () => {
    const { container, rerender } = render(<VerdictFlash kind="ok" nonce={1} />);
    await act(async () => {});
    const first = container.querySelector(".pm-flash");
    expect(first).toHaveAttribute("data-kind", "ok");
    expect(first).toHaveAttribute("aria-hidden", "true");
    rerender(<VerdictFlash kind="ok" nonce={2} />);
    expect(container.querySelector(".pm-flash")).not.toBe(first);
  });
  it("an arrival alternates keyframe a and b without remounting its content", async () => {
    const { container, rerender } = render(<ResultArrival nonce={1} kind="ok"><input aria-label="filter" /></ResultArrival>);
    await act(async () => {});
    const input = screen.getByLabelText("filter");
    const wrapper = container.firstElementChild!;
    expect(wrapper).toHaveAttribute("data-ab", "a");
    rerender(<ResultArrival nonce={2} kind="err"><input aria-label="filter" /></ResultArrival>);
    expect(container.firstElementChild).toHaveAttribute("data-ab", "b");
    expect(container.firstElementChild).toHaveAttribute("data-kind", "err");
    expect(screen.getByLabelText("filter")).toBe(input);
  });
  it("reduced motion: no flash and no arrival class at all", async () => {
    writeMotionPref("reduce");
    const flash = render(<VerdictFlash kind="bad" nonce={3} />);
    const arr = render(<ResultArrival nonce={3} kind="err"><p>x</p></ResultArrival>);
    await act(async () => {});
    expect(flash.container.querySelector(".pm-flash")).toBeNull();
    expect(arr.container.querySelector(".pm-ab")).toBeNull();
  });
});

describe("Python result", () => {
  const fail = { ok: false, message: "A test failed: x", ms: 12, counts: { visible: { passed: 0, total: 1, failures: [{ test: "assert f(2) == 5", error: "AssertionError", got: "4" }] } } };
  it("a failed check shows the test and the value the code returned, with the old text unchanged", () => {
    render(<PyTestResult result={fail} />);
    expect(screen.getByText("Tests Incomplete")).toBeInTheDocument();
    expect(screen.getByText("A test failed: x")).toBeInTheDocument();
    expect(screen.getByTestId("py-got-value")).toHaveTextContent("4");
    expect(screen.getByText("assert f(2) == 5")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Checks passed" })).toHaveAttribute("aria-valuenow", "0");
  });
  it("a pass says All Tests Passed! and lists no failed rows", () => {
    render(<PyTestResult result={{ ok: true, message: "All tests passed.", ms: 3, counts: { visible: { passed: 2, total: 2, failures: [] } } }} />);
    expect(screen.getByText(/All Tests Passed!/)).toBeInTheDocument();
    expect(screen.queryByTestId("py-got-rows")).toBeNull();
    expect(screen.getByRole("progressbar", { name: "Checks passed" })).toHaveAttribute("aria-valuenow", "2");
  });
  it("without counts (a result from the NotImplementedError guard) there is no meter and no rows", () => {
    render(<PyTestResult result={{ ok: false, message: "Starter raises." }} />);
    expect(screen.queryByTestId("py-pass-meter")).toBeNull();
    expect(screen.queryByTestId("py-got-rows")).toBeNull();
  });
  it("a failure without a got value shows the test only", () => {
    render(<PyGotRows counts={{ visible: { passed: 0, total: 1, failures: [{ test: "assert g()", error: "AssertionError" }] } }} />);
    expect(screen.getByText("assert g()")).toBeInTheDocument();
    expect(screen.queryByTestId("py-got-value")).toBeNull();
  });
});

describe("reserved space and safety", () => {
  it("the editor skeleton has the panel's own box: bordered card, a toolbar row and the panel's fill-mode body height", () => {
    const html = renderToString(<EditorSkeleton />);
    expect(html).toContain("rounded-card");
    expect(html).toContain("min-h-[var(--pm-toolbar-h,48px)]");
    expect(html).toContain("h-[680px]");
    expect(html).toContain("lg:h-[80vh]");
  });
  it("the timer slot is an empty reserved box in the server HTML and holds the timer once it mounts", () => {
    const html = renderToString(<TimerSlot>{null}</TimerSlot>);
    expect(html).toContain("min-h-[34px]");
    expect(html).toContain('data-testid="timer-slot"');
    expect(html).toMatch(/><\/span>$/);
    render(<TimerSlot><span>00:05</span></TimerSlot>);
    expect(screen.getByTestId("timer-slot")).toHaveTextContent("00:05");
  });
  it("a value that is true when the page loads is not 'became true'; a flip after settling is", async () => {
    vi.useFakeTimers();
    function Probe({ v }: { v: boolean }) { return <span data-testid="p">{String(useBecameTrue(v))}</span>; }
    const { rerender } = render(<Probe v />);
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(screen.getByTestId("p")).toHaveTextContent("false");
    rerender(<Probe v={false} />);
    rerender(<Probe v />);
    expect(screen.getByTestId("p")).toHaveTextContent("true");
    vi.useRealTimers();
  });
  it("no practice-motion file imports gsap (it only loads through the foundation loader) and every CSS animation is transform, opacity or clip-path", () => {
    const dir = join(__dirname, "..", "site", "components", "practice-motion");
    for (const f of readdirSync(dir)) {
      const text = readFileSync(join(dir, f), "utf8");
      expect(text, f).not.toMatch(/from\s+["']gsap/);
      if (f.endsWith(".css")) {
        for (const kf of text.matchAll(/@keyframes[^{]+{([\s\S]*?)}\s*(?=@keyframes|\.|\/\*|$)/g)) {
          const props = [...kf[1].matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
          for (const p of props) expect(["opacity", "transform", "clip-path"], `${f}: ${p}`).toContain(p);
        }
      }
    }
  });
  it("the stylesheet silences every practice animation under both reduced-motion switches", () => {
    const css = readFileSync(join(__dirname, "..", "site", "components", "practice-motion", "practiceMotion.css"), "utf8");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(':root[data-df-motion="reduce"]');
    for (const cls of [".pm-arrive", ".pm-fade", ".pm-row", ".pm-ab", ".pm-flash", ".pm-dot"]) {
      const reducedBlock = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
      expect(reducedBlock, cls).toContain(cls);
    }
  });
});
