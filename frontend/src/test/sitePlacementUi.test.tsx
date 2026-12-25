/**
 * F2 placement check, UI: the prerender never shows a stored result (hydration-safe), /daily shows "Recommended for you: Day N"
 * after mount with the placed-past days on the roadmap, the result can be ignored, and the check itself runs end to end with the
 * item runners replaced by doubles (the real graders need PGlite and Pyodide; they are tested elsewhere).
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getProgress, replaceProgress, setDailyPath } from "../site/lib/progress";
import { PLACEMENT_BLOCKS, placementOutcome, readPlacement, savePlacement, type BlockOutcome } from "../site/lib/placement";
import { loadExerciseIndex } from "../site/lib/pyExercises";
import type { QuestionSummary } from "../site/types";

const page = vi.hoisted(() => ({ value: { data: {} as Record<string, unknown>, params: {} as Record<string, string> } }));
vi.mock("../site/SiteApp", () => ({ usePage: () => page.value }));
// Item runners: a pass and a fail button instead of the SQL / Python editors.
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
const outcome = (passed: string[]) => Object.fromEntries(PLACEMENT_BLOCKS.map((b) => [b.id, passed.includes(b.id) ? "passed" : "missed"])) as Record<string, BlockOutcome>;
const stored = (passed: string[]) => savePlacement(placementOutcome(outcome(passed), { at: "2026-12-20T10:00:00.000Z", sid: "pl-test" }));

beforeEach(() => {
  localStorage.clear();
  replaceProgress({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
  page.value = { data: { index: [], topics: [] }, params: {} };
});
afterEach(cleanup);

describe("/daily with a placement result", () => {
  it("the server render shows the invitation, never the stored result (no storage read during render)", () => {
    stored(["py-basics"]);
    const html = renderToString(<MemoryRouter><DailyPage /></MemoryRouter>);
    expect(html).toContain("placement check");
    expect(html).not.toContain("Recommended for you");
    expect(html).not.toContain("Placed past");
  });

  it("shows the invitation without a result", () => {
    render(<MemoryRouter><DailyPage /></MemoryRouter>);
    expect(screen.getByTestId("placement-invite")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "placement check" })).toHaveAttribute("href", "/daily/placement");
  });

  it("after mount: Recommended for you: Day N, today's lesson moves there, the roadmap marks placed days, nothing is completed", async () => {
    stored(["py-basics"]);
    render(<MemoryRouter><DailyPage /></MemoryRouter>);
    const banner = await screen.findByTestId("placement-banner");
    expect(within(banner).getByRole("heading", { name: "Recommended for you: Day 16" })).toBeInTheDocument();
    expect(within(banner).getByRole("link", { name: "Go to Day 16" })).toHaveAttribute("href", "/daily/day/16");
    expect(within(banner).getByRole("link", { name: "Retake" })).toHaveAttribute("href", "/daily/placement");
    expect(within(banner).getByText(/Placed past: Python basics/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^Day 16: / })).toBeInTheDocument();
    // Python fundamentals holds the placed days: open it and read the status.
    const header = screen.getAllByRole("button").find((b) => b.getAttribute("aria-expanded") !== null && b.textContent?.includes("Python fundamentals"))!;
    expect(header.textContent).toContain("placed past by your placement check");
    if (header.getAttribute("aria-expanded") === "false") fireEvent.click(header);
    const day1 = document.querySelector('[data-day-id="d001"]') as HTMLElement;
    expect(within(day1).getByText("Placed past")).toBeInTheDocument();
    expect(screen.getByText("Placed past (not completed)")).toBeInTheDocument();
    expect(Object.values(getProgress().daily?.days ?? {}).some((d) => d.completedAt)).toBe(false);
  });

  it("Ignore result removes the recommendation and the marks", async () => {
    stored(["py-basics"]);
    render(<MemoryRouter><DailyPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Ignore result" }));
    expect(screen.queryByTestId("placement-banner")).toBeNull();
    expect(screen.getByTestId("placement-invite")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^Day 1: / })).toBeInTheDocument();
    expect(readPlacement()).toBeNull();
  });
});

describe("/daily/placement", () => {
  it("prerenders a neutral shell", () => {
    const html = renderToString(<MemoryRouter><PlacementPage /></MemoryRouter>);
    expect(html).toContain("Placement check");
    expect(html).not.toContain("Recommended for you");
  });

  it("runs the check: graded tasks, skips, the path question, then a saved result and the path set", async () => {
    page.value = { data: { index, topics: [], exercises: await loadExerciseIndex() }, params: {} };
    render(<MemoryRouter><PlacementCheck /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Start the check" }));
    const next = () => fireEvent.click(screen.getByRole("button", { name: "Next question" }));
    const right = () => fireEvent.click(screen.getByRole("button", { name: "Submit a right answer" }));
    const wrong = () => fireEvent.click(screen.getByRole("button", { name: "Submit a wrong answer" }));
    const skip = () => fireEvent.click(screen.getByRole("button", { name: "Skip: I have not learned this yet" }));

    expect(screen.getByTestId("placement-position")).toHaveTextContent("Question 1 of 7");
    expect(screen.getByRole("button", { name: "Next question" })).toBeDisabled();
    right(); next(); // Python basics: passed
    skip(); // Intermediate Python: skipped
    wrong(); right(); next(); // SQL basics: passed on the second try
    wrong(); next(); // Advanced SQL: missed
    skip(); // NumPy
    right(); next(); // pandas: passed
    expect(screen.getByTestId("placement-position")).toHaveTextContent("Question 7 of 7");
    fireEvent.click(screen.getByText("Data Analyst path"));
    fireEvent.click(screen.getByRole("button", { name: "See my result" }));

    const result = screen.getByTestId("placement-result");
    expect(within(result).getByRole("heading", { name: "Recommended for you: Day 16" })).toBeInTheDocument();
    expect(within(result).getByRole("link", { name: /Go to Day 16/ })).toHaveAttribute("href", "/daily/day/16");
    const rec = readPlacement()!;
    expect(rec.placed).toEqual(["python-fundamentals", "sql-fundamentals", "pandas"]);
    expect(rec.blocks).toEqual({ "py-basics": "passed", "py-more": "skipped", "sql-basics": "passed", "sql-advanced": "missed", numpy: "skipped", pandas: "passed" });
    expect(rec.path).toBe("analyst");
    expect(getProgress().daily?.path).toBe("analyst");
    expect(Object.values(getProgress().daily?.days ?? {}).some((d) => d.completedAt)).toBe(false);
    // Each task is stored like a practice assessment item: first-try pass in `ok`, a retried pass marked.
    const assess = (getProgress().events ?? []).filter((e) => e.t === "assess" && e.sid === rec.sid);
    expect(rec.sid.startsWith("pl-")).toBe(true);
    // The two skips with no attempt (Intermediate Python, NumPy) record nothing: no failed attempt is invented.
    expect(assess).toHaveLength(4);
    expect(assess.filter((e) => e.ok)).toHaveLength(2);
    expect(assess.filter((e) => e.kind === "retry-pass")).toHaveLength(1);
  });

  it("never switches a path the learner already chose", async () => {
    act(() => setDailyPath("engineer"));
    page.value = { data: { index, topics: [], exercises: await loadExerciseIndex() }, params: {} };
    render(<MemoryRouter><PlacementCheck /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Start the check" }));
    for (let i = 0; i < PLACEMENT_BLOCKS.length; i++) fireEvent.click(screen.getByRole("button", { name: "Skip: I have not learned this yet" }));
    fireEvent.click(screen.getByText("Data Analyst path"));
    fireEvent.click(screen.getByRole("button", { name: "See my result" }));
    expect(screen.getByRole("heading", { name: "Recommended for you: Day 1" })).toBeInTheDocument();
    expect(screen.getByText(/your current path is unchanged/)).toBeInTheDocument();
    expect(getProgress().daily?.path).toBe("engineer");
    // Six skips without an attempt: the result says "skipped", and no assess event (no failed attempt) was written.
    expect(Object.values(readPlacement()!.blocks)).toEqual(Array(PLACEMENT_BLOCKS.length).fill("skipped"));
    expect((getProgress().events ?? []).filter((e) => e.t === "assess")).toHaveLength(0);
  });
});
