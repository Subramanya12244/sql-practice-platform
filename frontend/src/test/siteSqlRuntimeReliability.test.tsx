// Audit fix Dec 23 (AR-A / R07, AR-C, AC-A, AC-B, Redesign 1): SQL runtime reliability and the results panel.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider } from "../contexts/ThemeContext";
import { ToastProvider } from "../components/Toast";
import { ResultsPanel, resultAnnouncement } from "../components/ResultsPanel";
import { setMonacoLoaderForTest } from "../site/lib/monacoLoad";
import { setCodeMirrorLoaderForTest } from "../site/lib/editor/cmLoad";
import { getProgress, resetProgress } from "../site/lib/progress";
import type { ResultTab } from "../types";

vi.mock("@monaco-editor/react", () => ({ default: () => <div data-testid="monaco-stub">monaco</div> }));
const db = { getDb: vi.fn(), getSchemas: vi.fn(), runQuery: vi.fn(), submitQuery: vi.fn() };
vi.mock("../site/lib/browserDb", () => ({
  getDb: (...a: unknown[]) => db.getDb(...a),
  getSchemas: (...a: unknown[]) => db.getSchemas(...a),
  runQuery: (...a: unknown[]) => db.runQuery(...a),
  submitQuery: (...a: unknown[]) => db.submitQuery(...a),
}));
import PracticePanel from "../site/components/PracticePanel";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
Element.prototype.scrollIntoView ??= () => undefined;

const Q = { number: 99, slug: "q99", title: "T", topic: "basics", difficulty: "Easy", starter: "SELECT 1;", referenceQuery: "SELECT 1", sortRequired: false, tables: [] } as never;
const OK = { success: true, columns: ["n"], rows: [[1]], row_count: 1, execution_time_ms: 2 };
const WRONG = { correct: false, message: "Your result does not match.", feedback: ["Your query returned: 2 rows"], level_changed: false, your_row_count: 2, expected_row_count: 1 };
const TIMEOUT = { correct: false, message: "Query took longer than 8s and was stopped.", feedback: [], level_changed: false, error_type: "TIMEOUT" };

function renderPanel(onSolved = vi.fn()) {
  render(<MemoryRouter><ThemeProvider><ToastProvider><PracticePanel question={Q} onSolved={onSolved} /></ToastProvider></ThemeProvider></MemoryRouter>);
  return onSolved;
}
/** The plain textarea (Monaco's CDN "down"): typing and shortcuts work without Monaco. */
const editor = async () => (await screen.findByLabelText("SQL editor")) as HTMLTextAreaElement;

// The first render of the panel compiles a lot of lazy code: give async queries more than the 1 s default.
configure({ asyncUtilTimeout: 8000 });

beforeEach(() => {
  localStorage.clear();
  resetProgress();
  setMonacoLoaderForTest(() => Promise.reject(new Error("cdn down")));
  // Both editor engines unavailable (hybrid editor): the plain textarea these tests type into.
  setCodeMirrorLoaderForTest(() => Promise.reject(new Error("chunk down")));
  db.getDb.mockReset().mockResolvedValue({});
  db.getSchemas.mockReset().mockResolvedValue([]);
  db.runQuery.mockReset().mockResolvedValue(OK);
  db.submitQuery.mockReset().mockResolvedValue(WRONG);
});
afterEach(() => { cleanup(); setMonacoLoaderForTest(null); setCodeMirrorLoaderForTest(null); });

describe("a submit that never reached a verdict is not a wrong attempt (AR-A)", () => {
  it("timeout: no attempt recorded, onSolved not told, shown as a Timeout error (not a verdict); the buttons come back", async () => {
    db.submitQuery.mockResolvedValue(TIMEOUT);
    const onSolved = renderPanel();
    await editor();
    fireEvent.click(screen.getByRole("button", { name: /^Submit/ }));
    await screen.findByText("Timeout");
    expect(getProgress().questions[99]?.attempts ?? 0).toBe(0);
    expect(onSolved).not.toHaveBeenCalled();
    expect(screen.queryByTestId("verdict")).toBeNull();
    expect(screen.getByRole("button", { name: /^Submit/ })).toBeEnabled();
  });

  it("start-up failure and Stop are not attempts either", async () => {
    db.submitQuery.mockResolvedValueOnce({ ...TIMEOUT, error_type: "STARTUP", message: "The practice database could not start, so your query was not run. Try again." })
      .mockResolvedValueOnce({ ...TIMEOUT, error_type: "STOPPED", message: "Query stopped." });
    const onSolved = renderPanel();
    await editor();
    fireEvent.click(screen.getByRole("button", { name: /^Submit/ }));
    await screen.findByText("Database not started");
    fireEvent.click(screen.getByRole("button", { name: /^Submit/ }));
    await screen.findByText("Stopped");
    expect(getProgress().questions[99]?.attempts ?? 0).toBe(0);
    expect(onSolved).not.toHaveBeenCalled();
  });

  it("control: a real wrong answer is still recorded and shown as a verdict", async () => {
    const onSolved = renderPanel();
    await editor();
    fireEvent.click(screen.getByRole("button", { name: /^Submit/ }));
    await screen.findByTestId("verdict");
    expect(getProgress().questions[99]?.attempts).toBe(1);
    expect(onSolved).toHaveBeenCalledTimes(1);
  });
});

describe("Run, Submit and Explain clean up after a thrown error (AR-C)", () => {
  it("Run: the error is shown and Run All is enabled again", async () => {
    db.runQuery.mockRejectedValue(new Error("worker exploded"));
    renderPanel();
    await editor();
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    await screen.findByText("Could not finish");
    expect(screen.getByRole("button", { name: /Run All/ })).toBeEnabled();
    expect(document.body.textContent).not.toMatch(/worker exploded/);
  });

  it("Submit: Submit is enabled again and nothing is recorded", async () => {
    db.submitQuery.mockRejectedValue(new Error("boom"));
    renderPanel();
    await editor();
    fireEvent.click(screen.getByRole("button", { name: /^Submit/ }));
    await screen.findByText("Could not finish");
    expect(screen.getByRole("button", { name: /^Submit/ })).toBeEnabled();
    expect(getProgress().questions[99]?.attempts ?? 0).toBe(0);
  });

  it("Explain: a thrown error becomes a plain message", async () => {
    db.runQuery.mockRejectedValue(new Error("boom"));
    renderPanel();
    await editor();
    fireEvent.click(screen.getByRole("button", { name: /Explain plan/ }));
    await screen.findByText("Could not explain this query. Try again.");
  });
});

describe("the panel before anything ran, Stop and the submit shortcut", () => {
  it("clicking into the editor shows no Running… and no (0 rows)", async () => {
    let finish!: (v: unknown) => void;
    db.getDb.mockReturnValue(new Promise((r) => { finish = r; })); // the database is still loading
    renderPanel();
    fireEvent.focus(await editor());
    await screen.findByText(/Starting PostgreSQL/);
    expect(document.body.textContent).not.toMatch(/Running…|Submitting…|\(0 rows\)/);
    expect(screen.getByRole("button", { name: /Run All/ })).toBeEnabled();
    await act(async () => { finish({}); });
  });

  it("Ctrl+Shift+S submits from the editor", async () => {
    renderPanel();
    fireEvent.keyDown(await editor(), { key: "S", ctrlKey: true, shiftKey: true });
    await vi.waitFor(() => expect(db.submitQuery).toHaveBeenCalledTimes(1));
  });

  it("a Stop button shows only while a query runs", async () => {
    let finish!: (v: unknown) => void;
    db.runQuery.mockReturnValue(new Promise((r) => { finish = r; }));
    renderPanel();
    await editor();
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    await screen.findByRole("button", { name: "Stop" });
    await act(async () => { finish({ success: false, columns: [], rows: [], error_type: "STOPPED", message: "Query stopped." }); });
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    await screen.findByText("Stopped");
  });
});

describe("live region (AC-A) and stale results (Redesign 1)", () => {
  it("announces rows, columns and time after a run", async () => {
    renderPanel();
    await editor();
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    await vi.waitFor(() => expect(screen.getByTestId("results-live").textContent).toBe("1 row, 1 column, 2 ms"));
    expect(screen.getByTestId("results-live")).toHaveAttribute("aria-live", "polite");
  });

  it("a result from older SQL says so; Run again runs the editor's current text", async () => {
    renderPanel();
    const box = await editor();
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    await vi.waitFor(() => expect(db.runQuery).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("stale-result")).toBeNull();
    fireEvent.change(box, { target: { value: "SELECT 2" } });
    const bar = await screen.findByTestId("stale-result");
    expect(bar.textContent).toContain("From an earlier version of your query.");
    fireEvent.click(within(bar).getByRole("button", { name: /Run again/ }));
    await vi.waitFor(() => expect(db.runQuery).toHaveBeenCalledTimes(2));
    expect(db.runQuery.mock.calls[1][0]).toBe("SELECT 2");
    await vi.waitFor(() => expect(screen.queryByTestId("stale-result")).toBeNull());
  });

  it("a verdict for other SQL than the rows on screen does not sit on those rows", async () => {
    renderPanel();
    const box = await editor();
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    await screen.findByText("1 row, 1 column, 2 ms");
    fireEvent.change(box, { target: { value: "SELECT 3" } });
    fireEvent.click(screen.getByRole("button", { name: /^Submit/ }));
    await screen.findByTestId("verdict");
    expect(screen.getByText("Run the query to see its rows.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("ResultsPanel", () => {
  const tab = (id: string, title: string): ResultTab => ({ id, title, sql: "SELECT 1", scope: "all", result: { ...OK } });
  const wrap = (ui: React.ReactElement) => render(<ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider>);

  it("the live region is always present and speaks only when a result arrives", () => {
    const props = { activeTabId: "a", onSelectTab: () => {}, onCloseTab: () => {} };
    const { rerender } = wrap(<ResultsPanel tabs={[]} {...props} />);
    const live = screen.getByTestId("results-live");
    expect(live.textContent).toBe("");
    rerender(<ThemeProvider><ToastProvider><ResultsPanel tabs={[{ ...tab("a", "Result 1"), result: { success: true, columns: ["a", "b"], rows: [[1, 2], [3, 4]], row_count: 2, execution_time_ms: 12 } }]} {...props} /></ToastProvider></ThemeProvider>);
    expect(live.textContent).toBe("2 rows, 2 columns, 12 ms");
    rerender(<ThemeProvider><ToastProvider><ResultsPanel tabs={[{ ...tab("a", "Result 1"), result: { success: false, columns: [], rows: [], error_type: "TIMEOUT", message: "Query took longer than 8s and was stopped." } }]} {...props} /></ToastProvider></ThemeProvider>);
    expect(live.textContent).toBe("Timeout: Query took longer than 8s and was stopped.");
  });

  it("the grader's diagnosis is listed in the verdict once (not repeated from feedback)", () => {
    const msg = "Rename column(s): n → total (use AS).";
    wrap(<ResultsPanel tabs={[]} activeTabId={null} onSelectTab={() => {}} onCloseTab={() => {}} submitResult={{ correct: false, message: "No match.", feedback: [msg, "Check the column names."], level_changed: false, diagnosis: [{ kind: "columns", message: msg }] }} />);
    const d = screen.getByTestId("verdict-diagnosis");
    expect(within(d).getByText(msg)).toHaveAttribute("data-kind", "columns");
    expect(screen.getAllByText(msg)).toHaveLength(1);
    expect(screen.getByText("Check the column names.")).toBeInTheDocument();
  });

  it("announcement text for a verdict", () => {
    expect(resultAnnouncement(null, { correct: true, message: "Correct!", feedback: [], level_changed: false, expected_row_count: 5 })).toBe("ROWS MATCH 5/5. Correct!");
  });

  it("result tabs are a tablist with a roving tabindex and arrow keys", async () => {
    const onSelectTab = vi.fn();
    const onCloseTab = vi.fn();
    wrap(<ResultsPanel tabs={[tab("a", "Result 1"), tab("b", "Result 2"), tab("c", "Result 3")]} activeTabId="a" onSelectTab={onSelectTab} onCloseTab={onCloseTab} />);
    const list = screen.getByRole("tablist", { name: "Result tabs" });
    const tabs = within(list).getAllByRole("tab");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(onSelectTab).toHaveBeenLastCalledWith("b");
    fireEvent.keyDown(tabs[0], { key: "ArrowLeft" });
    expect(onSelectTab).toHaveBeenLastCalledWith("c");
    fireEvent.keyDown(tabs[0], { key: "End" });
    expect(onSelectTab).toHaveBeenLastCalledWith("c");
    fireEvent.keyDown(tabs[0], { key: "Delete" });
    expect(onCloseTab).toHaveBeenCalledWith("a");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "result-tab-a");
  });
});

describe("PracticePanel query tabs (AC-B)", () => {
  it("are a tablist; arrow keys move between queries", async () => {
    localStorage.setItem("sqlp.qtabs.q99", JSON.stringify([{ id: "t2", name: "Query 2", sql: "SELECT 2" }]));
    renderPanel();
    const box = await editor();
    const list = screen.getByRole("tablist", { name: "Queries" });
    const [q1, q2] = within(list).getAllByRole("tab");
    expect(q1).toHaveAttribute("aria-selected", "true");
    expect(q2.tabIndex).toBe(-1);
    fireEvent.keyDown(q1, { key: "ArrowRight" });
    await vi.waitFor(() => expect(within(list).getAllByRole("tab")[1]).toHaveAttribute("aria-selected", "true"));
    expect(((await editor()) as HTMLTextAreaElement).value).toBe("SELECT 2");
    void box;
  });
});
