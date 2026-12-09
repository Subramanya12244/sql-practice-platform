// Decision S15: Ctrl/Cmd+Enter runs only from the editor. No window-level listener: a key press on the page, a comment box or any
// other input never runs the learner's SQL. The fallback textarea (Monaco unavailable) keeps both run shortcuts.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "../contexts/ThemeContext";
import { ToastProvider } from "../components/Toast";
import { setMonacoLoaderForTest } from "../site/lib/monacoLoad";

vi.mock("@monaco-editor/react", () => ({ default: () => <div data-testid="monaco-stub">monaco</div> }));
import { SqlEditor } from "../components/SqlEditor";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;

afterEach(() => { cleanup(); setMonacoLoaderForTest(null); delete (window as { monaco?: unknown }).monaco; });

const props = () => ({ value: "SELECT 1;", onChange: vi.fn(), onRun: vi.fn(), resultTarget: "same" as const, onResultTargetChange: vi.fn() });
const wrap = (ui: React.ReactElement) => render(<ThemeProvider><ToastProvider><textarea aria-label="Comment" />{ui}</ToastProvider></ThemeProvider>);

describe("run shortcut focus rule", () => {
  it("Ctrl/Cmd+Enter on the page or in another text field does not run", async () => {
    (window as { monaco?: unknown }).monaco = { editor: {} };
    const p = props();
    wrap(<SqlEditor {...p} />);
    expect(await screen.findByTestId("monaco-stub")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Enter", metaKey: true });
    fireEvent.keyDown(document.body, { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(screen.getByLabelText("Comment"), { key: "Enter", ctrlKey: true });
    expect(p.onRun).not.toHaveBeenCalled();
  });
  it("the fallback textarea runs all and runs the selection", async () => {
    setMonacoLoaderForTest(() => Promise.reject(new Error("offline")), { timeoutMs: 10 });
    const p = props();
    wrap(<SqlEditor {...p} />);
    const box = await screen.findByLabelText("SQL editor") as HTMLTextAreaElement;
    fireEvent.keyDown(box, { key: "Enter", metaKey: true });
    expect(p.onRun).toHaveBeenCalledWith({ sql: "SELECT 1;", scope: "all" });
    box.setSelectionRange(0, 6);
    fireEvent.keyDown(box, { key: "Enter", ctrlKey: true, shiftKey: true });
    expect(p.onRun).toHaveBeenLastCalledWith({ sql: "SELECT", scope: "selection" });
  });
});
