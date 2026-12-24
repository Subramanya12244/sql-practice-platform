// UX-003: the code editor (Monaco from the CDN) fails closed and usefully. A bounded wait, a plain-language message, a Retry that
// really starts a new attempt (the library loader would stay rejected forever), a plain textarea that still works, SQL still runnable.
// Hybrid editor (2026-12-15): when Monaco fails, CodeMirror (a same-origin lazy chunk) stands in first; the textarea is the last
// resort, so the textarea tests below make the CodeMirror chunk fail too ("both editors unavailable").
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "../contexts/ThemeContext";
import { ToastProvider } from "../components/Toast";
import { MONACO_LOAD_MESSAGE, MONACO_TIMEOUT_MS, loadMonaco, monacoReady, setMonacoLoaderForTest, useMonacoLoad } from "../site/lib/monacoLoad";
import { clearDiagnosticEvents, getDiagnosticEvents } from "../site/lib/diagnostics";
import { setCodeMirrorLoaderForTest, type CmModule } from "../site/lib/editor/cmLoad";
import { __resetEngineChoice } from "../site/lib/editor/engine";

// The real <Editor> would try the network itself; a stub shows when (and only when) the page decided Monaco is usable.
vi.mock("@monaco-editor/react", () => ({ default: () => <div data-testid="monaco-stub">monaco</div> }));
const db = { getDb: vi.fn(), getSchemas: vi.fn(), runQuery: vi.fn(), submitQuery: vi.fn() };
vi.mock("../site/lib/browserDb", () => ({ getDb: (...a: unknown[]) => db.getDb(...a), getSchemas: (...a: unknown[]) => db.getSchemas(...a), runQuery: (...a: unknown[]) => db.runQuery(...a), submitQuery: (...a: unknown[]) => db.submitQuery(...a) }));
import { MemoryRouter } from "react-router-dom";
import PracticePanel from "../site/components/PracticePanel";
import { SqlEditor } from "../components/SqlEditor";
import CodeEditor from "../site/components/CodeEditor";

(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;

const RAW = "Failed to fetch dynamically imported module: https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs/loader.js";
const wrap = (ui: React.ReactElement) => render(<ThemeProvider><ToastProvider>{ui}</ToastProvider></ThemeProvider>);

const cmDown = () => setCodeMirrorLoaderForTest(() => Promise.reject(new Error("CodeMirror chunk offline")));
const cmStub = vi.fn((p: { value: string; label: string }) => <div data-testid="cm-stub" aria-label={p.label}>{p.value}</div>);
const cmUp = () => setCodeMirrorLoaderForTest(() => Promise.resolve({ CmEditor: cmStub, default: cmStub } as unknown as CmModule));

beforeEach(() => { clearDiagnosticEvents(); vi.useFakeTimers(); cmDown(); });
afterEach(() => { cleanup(); vi.useRealTimers(); setMonacoLoaderForTest(null); setCodeMirrorLoaderForTest(null); __resetEngineChoice(); delete (window as { monaco?: unknown }).monaco; });

function Probe() {
  const { status, retry } = useMonacoLoad();
  return <div><span data-testid="status">{status}</span><button onClick={retry}>retry</button></div>;
}

describe("monaco loader: bounded, retryable, never a cached rejection", () => {
  it("a loader that never answers is given up after the time limit and reported as failed", async () => {
    setMonacoLoaderForTest(() => new Promise(() => undefined)); // never settles, ignores the abort signal
    render(<Probe />);
    expect(screen.getByTestId("status").textContent).toBe("loading");
    await act(async () => { await vi.advanceTimersByTimeAsync(MONACO_TIMEOUT_MS - 1); });
    expect(screen.getByTestId("status").textContent).toBe("loading");
    await act(async () => { await vi.advanceTimersByTimeAsync(2); });
    expect(screen.getByTestId("status").textContent).toBe("failed");
  });

  it("Retry calls the loader again (a failure is not remembered) and recovers", async () => {
    const attempts = vi.fn<(s: AbortSignal) => Promise<void>>()
      .mockRejectedValueOnce(new Error(RAW))
      .mockResolvedValueOnce(undefined);
    setMonacoLoaderForTest(attempts);
    render(<Probe />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByTestId("status").textContent).toBe("failed");
    expect(attempts).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("retry"));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(attempts).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("status").textContent).toBe("ready");
    expect(monacoReady()).toBe(true);
  });

  it("two editors on one page share one attempt", async () => {
    const attempts = vi.fn<(s: AbortSignal) => Promise<void>>(() => new Promise((r) => setTimeout(r, 50)));
    setMonacoLoaderForTest(attempts);
    const a = loadMonaco(), b = loadMonaco();
    await vi.advanceTimersByTimeAsync(60);
    await Promise.all([a, b]);
    expect(attempts).toHaveBeenCalledTimes(1);
  });

  it("the raw loader error goes to the diagnostics log only", async () => {
    setMonacoLoaderForTest(() => Promise.reject(new Error(RAW)));
    await expect(loadMonaco()).rejects.toThrow();
    const ev = getDiagnosticEvents().find((e) => e.code === "EDITOR_CDN_LOAD");
    expect(ev?.technicalMessage).toContain("Failed to fetch dynamically imported module");
    expect(ev?.userMessage).toBe(MONACO_LOAD_MESSAGE);
  });
});

describe("SQL editor with the CDN down", () => {
  const props = (over = {}) => ({ value: "SELECT 1;", onChange: vi.fn(), onRun: vi.fn(), resultTarget: "same" as const, onResultTargetChange: vi.fn(), ...over });

  it("shows the message (not the raw error) after the timeout, keeps the SQL, and lets the learner type and run it", async () => {
    setMonacoLoaderForTest(() => new Promise((_, rej) => setTimeout(() => rej(new Error(RAW)), 200)));
    const p = props();
    wrap(<SqlEditor {...p} />);
    expect(screen.queryByTestId("monaco-stub")).toBeNull();
    expect(screen.getByText(/Loading the code editor/)).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(screen.getByRole("alert").textContent).toContain(MONACO_LOAD_MESSAGE);
    expect(document.body.textContent).not.toMatch(/dynamically imported|jsdelivr/i);
    const box = screen.getByLabelText(/SQL editor/i) as HTMLTextAreaElement;
    expect(box.value).toBe("SELECT 1;");
    fireEvent.change(box, { target: { value: "SELECT 2;" } });
    expect(p.onChange).toHaveBeenCalledWith("SELECT 2;");
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    expect(p.onRun).toHaveBeenCalledWith({ sql: "SELECT 1;", scope: "all" });
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true });
    expect(p.onRun.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("Run Selection works from the textarea selection", async () => {
    setMonacoLoaderForTest(() => Promise.reject(new Error(RAW)));
    const p = props({ value: "SELECT 1;\nSELECT 22;" });
    wrap(<SqlEditor {...p} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const box = screen.getByLabelText(/SQL editor/i) as HTMLTextAreaElement;
    box.setSelectionRange(10, 20);
    fireEvent.select(box);
    fireEvent.click(screen.getByRole("button", { name: /Run selection/i }));
    expect(p.onRun).toHaveBeenCalledWith({ sql: "SELECT 22;", scope: "selection" });
  });

  it("Retry re-invokes the loader and the real editor replaces the fallback", async () => {
    const attempts = vi.fn<(s: AbortSignal) => Promise<void>>().mockRejectedValueOnce(new Error(RAW)).mockResolvedValueOnce(undefined);
    setMonacoLoaderForTest(attempts);
    wrap(<SqlEditor {...props()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(attempts).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("monaco-stub")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Python/SQL code editor (CodeEditor) with the CDN down", () => {
  it("falls back to a labelled textarea with the message and runs on Ctrl+Enter; Retry recovers", async () => {
    const attempts = vi.fn<(s: AbortSignal) => Promise<void>>().mockRejectedValueOnce(new Error(RAW)).mockResolvedValueOnce(undefined);
    setMonacoLoaderForTest(attempts);
    const onChange = vi.fn(), onRun = vi.fn();
    wrap(<CodeEditor value="print(1)" onChange={onChange} onRun={onRun} label="solution.py editor" language="python" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByRole("alert").textContent).toContain(MONACO_LOAD_MESSAGE);
    const box = screen.getByLabelText("solution.py editor") as HTMLTextAreaElement;
    expect(box.value).toBe("print(1)");
    fireEvent.change(box, { target: { value: "print(2)" } });
    expect(onChange).toHaveBeenCalledWith("print(2)");
    fireEvent.keyDown(box, { key: "Enter", metaKey: true });
    expect(onRun).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByTestId("monaco-stub")).toBeInTheDocument();
  });
});

describe("SQL practice page with only Monaco's CDN down (PGlite is bundled)", () => {
  const Q = { number: 99, slug: "q99", title: "T", topic: "basics", difficulty: "Easy", starter: "SELECT 1;", referenceQuery: "SELECT 1", sortRequired: false, tables: [] } as never;
  const OK = { success: true, columns: ["n"], rows: [[1]], row_count: 1, execution_time_ms: 2 };
  beforeEach(() => { vi.useRealTimers(); localStorage.clear(); db.getDb.mockReset().mockResolvedValue({}); db.getSchemas.mockReset().mockResolvedValue([]); db.runQuery.mockReset().mockResolvedValue(OK); });

  it("the learner can type SQL into the fallback textarea and run it against the real engine", async () => {
    setMonacoLoaderForTest(() => Promise.reject(new Error(RAW)));
    render(<MemoryRouter><ThemeProvider><ToastProvider><PracticePanel question={Q} /></ToastProvider></ThemeProvider></MemoryRouter>);
    const box = (await screen.findByLabelText("SQL editor")) as HTMLTextAreaElement;
    expect(screen.getByRole("alert").textContent).toContain(MONACO_LOAD_MESSAGE);
    fireEvent.change(box, { target: { value: "SELECT 42 AS answer" } });
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    await vi.waitFor(() => expect(db.runQuery).toHaveBeenCalled());
    expect(db.runQuery.mock.calls[0][0]).toBe("SELECT 42 AS answer");
    expect(document.body.textContent).not.toMatch(/dynamically imported|jsdelivr/i);
  });

  it("a database that fails to start shows a plain message with Retry, and Retry recovers", async () => {
    setMonacoLoaderForTest(() => Promise.resolve());
    db.getDb.mockRejectedValueOnce(new Error("wasm fetch failed")).mockResolvedValue({});
    render(<MemoryRouter><ThemeProvider><ToastProvider><PracticePanel question={Q} /></ToastProvider></ThemeProvider></MemoryRouter>);
    fireEvent.pointerDown(screen.getByRole("group", { name: "Query tabs" }));
    await screen.findByText(/practice database could not start/);
    expect(document.body.textContent).not.toMatch(/wasm fetch failed/);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText(/Ready · /);
  });
});

describe("hybrid editor: CodeMirror before the textarea", () => {
  const props = () => ({ value: "SELECT 1;", onChange: vi.fn(), onRun: vi.fn(), resultTarget: "same" as const, onResultTargetChange: vi.fn() });

  it("desktop: Monaco's CDN fails, CodeMirror stands in (no textarea, no alert) and Run All still runs", async () => {
    cmUp();
    setMonacoLoaderForTest(() => Promise.reject(new Error(RAW)));
    const p = props();
    wrap(<SqlEditor {...p} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByTestId("cm-stub")).toHaveTextContent("SELECT 1;");
    expect(screen.queryByTestId("editor-fallback")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelector("[data-editor-engine=codemirror]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Run All/ }));
    expect(p.onRun).toHaveBeenCalledWith({ sql: "SELECT 1;", scope: "all" });
  });

  it("touch device: CodeMirror directly, Monaco is never downloaded", async () => {
    cmUp();
    const attempts = vi.fn<(s: AbortSignal) => Promise<void>>(() => Promise.resolve());
    setMonacoLoaderForTest(attempts);
    const before = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q === "(pointer: coarse)", media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
    try {
      wrap(<CodeEditor value="print(1)" onChange={vi.fn()} label="solution.py editor" language="python" />);
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(screen.getByTestId("cm-stub")).toHaveAttribute("aria-label", "solution.py editor");
      expect(screen.queryByTestId("monaco-stub")).toBeNull();
      expect(attempts).not.toHaveBeenCalled();
    } finally {
      window.matchMedia = before;
    }
  });

  it("?editor=codemirror forces CodeMirror on desktop; ?editor=monaco forces Monaco", async () => {
    cmUp();
    setMonacoLoaderForTest(() => Promise.resolve());
    window.history.replaceState(null, "", "/?editor=codemirror");
    wrap(<SqlEditor {...props()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByTestId("cm-stub")).toBeInTheDocument();
    cleanup();
    __resetEngineChoice();
    window.history.replaceState(null, "", "/?editor=monaco");
    wrap(<SqlEditor {...props()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByTestId("monaco-stub")).toBeInTheDocument();
    window.history.replaceState(null, "", "/");
  });
});
