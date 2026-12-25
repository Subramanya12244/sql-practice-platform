// The practice panel around audit F4 and the "SELEC 1" quirk:
//  - "Fix it" puts the corrected SQL in the editor and runs nothing (one Run before, still one Run after).
//  - A Run the exercise refuses (READ_ONLY / SQL_POLICY) is not written to the mistake log; it never reached the database.
//    A Run that fails with an SQL error is still a run error, as before (audit C-07).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider } from "../contexts/ThemeContext";
import { ToastProvider } from "../components/Toast";
import { setMonacoLoaderForTest } from "../site/lib/monacoLoad";
import { setCodeMirrorLoaderForTest } from "../site/lib/editor/cmLoad";
import { getProgress, resetProgress } from "../site/lib/progress";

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
const err = (error_type: string, message: string, error_position?: number) => ({ success: false, columns: [], rows: [], error_type, message, error_position });

const renderPanel = () => render(<MemoryRouter><ThemeProvider><ToastProvider><PracticePanel question={Q} /></ToastProvider></ThemeProvider></MemoryRouter>);
const editor = async () => (await screen.findByLabelText("SQL editor")) as HTMLTextAreaElement;
const runAll = () => fireEvent.click(screen.getByRole("button", { name: /Run All/ }));

configure({ asyncUtilTimeout: 8000 });

beforeEach(() => {
  localStorage.clear();
  resetProgress();
  setMonacoLoaderForTest(() => Promise.reject(new Error("cdn down")));
  setCodeMirrorLoaderForTest(() => Promise.reject(new Error("chunk down")));
  db.getDb.mockReset().mockResolvedValue({});
  db.getSchemas.mockReset().mockResolvedValue([]);
  db.runQuery.mockReset();
  db.submitQuery.mockReset();
});
afterEach(() => { cleanup(); setMonacoLoaderForTest(null); setCodeMirrorLoaderForTest(null); });

describe("Fix it in the practice panel", () => {
  it("puts SELECT in place of SELEC in the editor and does not run it", async () => {
    db.runQuery.mockResolvedValue(err("SQL_ERROR", 'syntax error at or near "SELEC"', 1));
    renderPanel();
    const box = await editor();
    fireEvent.change(box, { target: { value: "SELEC 1" } });
    runAll();
    const line = await screen.findByTestId("sql-error-fix");
    expect(line.textContent).toContain("Fix: change SELEC to SELECT.");
    fireEvent.click(screen.getByRole("button", { name: "Fix it" }));
    expect((await editor()).value).toBe("SELECT 1");
    expect(db.runQuery).toHaveBeenCalledTimes(1);
    expect(db.submitQuery).not.toHaveBeenCalled();
    // The result is now from older text: Fix it is gone, the fix text stays.
    expect(screen.queryByRole("button", { name: "Fix it" })).toBeNull();
  });
});

describe("refused Runs and the mistake log", () => {
  it("a refused Run (READ_ONLY or SQL_POLICY) is not a mistake", async () => {
    db.runQuery.mockResolvedValueOnce(err("READ_ONLY", "DELETE statements change data, the schema or the session. This exercise is graded and read-only: write a SELECT."))
      .mockResolvedValueOnce(err("SQL_POLICY", "This statement could not be checked for safety."));
    renderPanel();
    await editor();
    runAll();
    await screen.findByText(/DELETE statements change data/);
    runAll();
    await screen.findByText(/could not be checked for safety/);
    expect(db.runQuery).toHaveBeenCalledTimes(2);
    expect(getProgress().mistakes?.["sql:99"]).toBeUndefined();
  });

  it("a Run with an SQL error is still a run error (not a graded mistake)", async () => {
    db.runQuery.mockResolvedValue(err("SQL_ERROR", 'syntax error at or near "SELEC"', 1));
    renderPanel();
    await editor();
    runAll();
    await screen.findByTestId("sql-error-hint");
    expect(getProgress().mistakes?.["sql:99"]).toMatchObject({ runErrors: 1, count: 0 });
  });
});
