/**
 * Editor workbench (src/site/components/editorTools): palette ranking and keyboard use, accessible names, Ctrl/⌘+K and F1 bound on
 * the editor host only (capture phase, never reaching page listeners), commands hidden by `when`, tool panels loaded only on first
 * open, the bottom sheet on phones, rebinding through the shortcuts panel, the settings popover writing the engine preference, and
 * Reset taking a history snapshot first.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useRef } from "react";
import EditorWorkbench from "../site/components/editorTools/EditorWorkbench";
import CommandPalette, { __clearRecent, fuzzyScore, noteRecent, rankCommands } from "../site/components/editorTools/CommandPalette";
import ShortcutsPanel from "../site/components/editorTools/ShortcutsPanel";
import { SHORTCUTS_KEY, __resetShortcutCache, setBinding } from "../site/lib/editorTools/shortcuts";
import { __clearCommands, registerCommands, type EditorCommand, type ToolContext } from "../site/lib/editorTools/types";

// Each tool panel module counts its own import: the drawer must not request one before the learner opens it.
const loads = vi.hoisted(() => ({ schema: 0, history: 0, tests: 0 }));
const protect = vi.hoisted(() => vi.fn());
vi.mock("../site/components/editorTools/SchemaTool", () => {
  loads.schema += 1;
  return { default: (p: { docKey: string; catalog?: unknown }) => <div data-testid="schema-panel">schema for {p.docKey} {p.catalog === undefined ? "loading" : "ready"}</div> };
});
vi.mock("../site/components/editorTools/HistoryTool", () => {
  loads.history += 1;
  return { default: () => <div data-testid="history-panel">history <button type="button">Name a checkpoint</button></div> };
});
vi.mock("../site/components/editorTools/TestsTool", () => {
  loads.tests += 1;
  return { default: (p: { docKey: string }) => <div data-testid="tests-panel">tests for {p.docKey}</div> };
});
vi.mock("../site/lib/snapshots/useSnapshots", () => ({ useSnapshots: () => ({ protect, flush: vi.fn() }) }));

let wide = true;
beforeEach(() => {
  wide = true;
  localStorage.clear();
  __resetShortcutCache();
  __clearRecent();
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: q.includes("min-width: 1024px") ? wide : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); __clearCommands(); vi.clearAllMocks(); localStorage.clear(); __resetShortcutCache(); });

function Host({ ctx, onReloadEditor, testsDocKey }: { ctx: ToolContext; onReloadEditor?: () => void; testsDocKey?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div>
      <div ref={ref} data-testid="host">
        <textarea aria-label="Fake editor" />
        <EditorWorkbench ctx={ctx} hostRef={ref} onReloadEditor={onReloadEditor} testsDocKey={testsDocKey} inlineResultsAvailable />
      </div>
      <textarea aria-label="Outside comment box" />
    </div>
  );
}

const sqlCtx = (actions: ToolContext["actions"] = {}): ToolContext => ({ host: "practice", language: "sql", editorApi: null, source: "select 1", docKey: "q1:main", actions });
const cmd = (id: string, title: string, group: string, extra: Partial<EditorCommand> = {}): EditorCommand => ({ id, title, group, run: vi.fn(), ...extra });

describe("palette ranking", () => {
  it("substring beats subsequence, word starts beat the middle, no match is -1", () => {
    expect(fuzzyScore("form", "Format")).toBeGreaterThan(fuzzyScore("fmt", "Format"));
    expect(fuzzyScore("fmt", "Format")).toBeGreaterThan(0);
    expect(fuzzyScore("his", "Toggle history")).toBeGreaterThan(fuzzyScore("ist", "Toggle history"));
    expect(fuzzyScore("xyz", "Format")).toBe(-1);
  });

  it("groups by GROUP_ORDER with recently used first, and filters by title and keywords", () => {
    const list = [cmd("v", "Toggle history", "View"), cmd("r", "Run", "Run", { keywords: ["execute"] }), cmd("e", "Format", "Edit"), cmd("n", "Go to line…", "Navigate")];
    expect(rankCommands(list, "").map((g) => g.group)).toEqual(["Run", "Edit", "Navigate", "View"]);
    noteRecent("v");
    const recent = rankCommands(list, "", ["v"]);
    expect(recent[0]).toEqual({ group: "Recently used", items: [list[0]] });
    expect(recent.flatMap((g) => g.items)).toHaveLength(4); // not listed twice
    expect(rankCommands(list, "exec").flatMap((g) => g.items.map((c) => c.id))).toEqual(["r"]);
    expect(rankCommands(list, "zzz")).toEqual([]);
  });

  it("is a named modal dialog with combobox + listbox; arrows, Enter and Escape work", async () => {
    const run = cmd("r", "Run", "Run");
    const fmt = cmd("f", "Format", "Edit");
    const onPick = vi.fn();
    const onClose = vi.fn();
    render(<CommandPalette commands={[run, fmt]} onPick={onPick} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Command palette" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const input = within(dialog).getByRole("combobox", { name: "Type a command" });
    expect(input).toHaveFocus();
    const listbox = screen.getByRole("listbox", { name: "Commands" });
    expect(within(listbox).getAllByRole("option")).toHaveLength(2);
    expect(within(listbox).getByRole("group", { name: "Run" })).toBeInTheDocument();
    expect(input.getAttribute("aria-activedescendant")).toBe(within(listbox).getByRole("option", { name: "Run" }).id);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(within(listbox).getByRole("option", { name: "Format" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onPick).toHaveBeenCalledWith(fmt);
    fireEvent.change(input, { target: { value: "nothing like it" } });
    expect(screen.getByText(/No command matches/)).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
    for (const b of screen.getAllByRole("button")) expect(b).toHaveAccessibleName();
  });
});

describe("workbench", () => {
  it("Ctrl/⌘+K and F1 open the palette only inside the host, before page listeners see them", async () => {
    const pageListener = vi.fn();
    window.addEventListener("keydown", pageListener);
    render(<Host ctx={sqlCtx()} />);
    const editor = screen.getByLabelText("Fake editor");
    editor.focus();
    const notPrevented = fireEvent.keyDown(editor, { key: "k", code: "KeyK", ctrlKey: true });
    expect(notPrevented).toBe(false); // preventDefault: the browser's own Ctrl+K does nothing
    expect(await screen.findByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(pageListener).not.toHaveBeenCalled(); // stopPropagation in the capture phase: Monaco's F1 palette never opens either
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Command palette" })).toBeNull());
    expect(editor).toHaveFocus(); // focus returns to the editor

    fireEvent.keyDown(editor, { key: "F1", code: "F1" });
    expect(await screen.findByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Command palette" })).toBeNull());

    // Outside the host nothing is bound.
    const outside = screen.getByLabelText("Outside comment box");
    expect(fireEvent.keyDown(outside, { key: "k", code: "KeyK", metaKey: true })).toBe(true);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole("dialog", { name: "Command palette" })).toBeNull();
    expect(pageListener).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", pageListener);
  });

  it("runs Format from the palette through the host action; commands without an action are not offered", async () => {
    const format = vi.fn();
    registerCommands([cmd("x.hidden", "Hidden feature", "Navigate", { when: () => false }), cmd("x.shown", "Shown feature", "Navigate")]);
    render(<Host ctx={sqlCtx({ format })} />);
    fireEvent.click(screen.getByRole("button", { name: "Commands" }));
    const input = await screen.findByRole("combobox", { name: "Type a command" });
    const listbox = screen.getByRole("listbox");
    expect(within(listbox).queryByRole("option", { name: "Run" })).toBeNull(); // no run action on this host
    expect(within(listbox).queryByRole("option", { name: /Hidden feature/ })).toBeNull();
    expect(within(listbox).getByRole("option", { name: /Shown feature/ })).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "format" } });
    expect(within(listbox).getAllByRole("option")[0]).toHaveTextContent("Format");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(format).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Command palette" })).toBeNull());
    expect(screen.getByRole("button", { name: "Commands" })).toHaveFocus();
  });

  it("loads a tool panel only when it is opened, and gives it the host context", async () => {
    render(<Host ctx={sqlCtx()} />);
    expect(loads).toEqual({ schema: 0, history: 0, tests: 0 });
    const schemaBtn = screen.getByRole("button", { name: "Schema" });
    fireEvent.click(schemaBtn);
    expect(await screen.findByTestId("schema-panel")).toHaveTextContent("schema for q1:main loading");
    expect(loads).toEqual({ schema: 1, history: 0, tests: 0 });
    expect(schemaBtn).toHaveAttribute("aria-pressed", "true");
    const drawer = screen.getByTestId("tool-drawer");
    expect(drawer).toHaveAttribute("data-layout", "side");
    expect(drawer).toHaveAttribute("aria-modal", "false");
    expect(screen.getByRole("separator", { name: "Resize the tool panel" })).toBeInTheDocument();
    fireEvent.keyDown(drawer, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("tool-drawer")).toBeNull());
    expect(schemaBtn).toHaveFocus();
  });

  it("phones get a modal bottom sheet that keeps focus inside and returns it on close", async () => {
    wide = false;
    render(<Host ctx={sqlCtx()} />);
    const historyBtn = screen.getByRole("button", { name: "History" });
    fireEvent.click(historyBtn);
    await screen.findByTestId("history-panel");
    const sheet = screen.getByRole("dialog", { name: "History" });
    expect(sheet).toHaveAttribute("data-layout", "bottom");
    expect(sheet).toHaveAttribute("aria-modal", "true");
    expect(sheet.className).toMatch(/max-h-\[85vh\]/);
    const close = within(sheet).getByRole("button", { name: "Close History" });
    const inner = within(sheet).getByRole("button", { name: "Name a checkpoint" });
    inner.focus();
    fireEvent.keyDown(inner, { key: "Tab" });
    expect(close).toHaveFocus(); // wraps from the last control to the first
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryByTestId("tool-drawer")).toBeNull());
    expect(historyBtn).toHaveFocus();
  });

  it("Python hosts get no Schema tool; Tests read the workspace's key", async () => {
    render(<Host ctx={{ host: "python", language: "python", editorApi: null, source: "x = 1", docKey: "py:two-sum:main.py" }} testsDocKey="py:two-sum" />);
    expect(screen.queryByRole("button", { name: "Schema" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tests" }));
    expect(await screen.findByTestId("tests-panel")).toHaveTextContent("tests for py:two-sum");
  });

  it("palette shortcuts can be rebound and act at once", async () => {
    setBinding("tool.history", "Alt+Shift+Y");
    render(<Host ctx={sqlCtx()} />);
    const editor = screen.getByLabelText("Fake editor");
    expect(fireEvent.keyDown(editor, { key: "H", code: "KeyH", altKey: true, shiftKey: true })).toBe(true); // old key is free again
    fireEvent.keyDown(editor, { key: "Ÿ", code: "KeyY", altKey: true, shiftKey: true });
    expect(await screen.findByTestId("history-panel")).toBeInTheDocument();
    // A binding for an action this host does not have lets the key through.
    expect(fireEvent.keyDown(editor, { key: "D", code: "KeyD", altKey: true, shiftKey: true })).toBe(true);
  });

  it("Reset from the palette snapshots the text first", async () => {
    const order: string[] = [];
    protect.mockImplementation(() => { order.push("protect"); });
    const reset = vi.fn(() => { order.push("reset"); });
    render(<Host ctx={sqlCtx({ reset })} />);
    fireEvent.click(screen.getByRole("button", { name: "Commands" }));
    const input = await screen.findByRole("combobox");
    fireEvent.change(input, { target: { value: "reset workspace" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(order).toEqual(["protect", "reset"]);
    expect(protect).toHaveBeenCalledWith("Before reset");
  });

  it("settings save the engine preference and offer to reload the editor", async () => {
    const reload = vi.fn();
    render(<Host ctx={sqlCtx()} onReloadEditor={reload} />);
    const btn = screen.getByRole("button", { name: "Settings" });
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    const pop = await screen.findByRole("dialog", { name: "Editor settings" });
    const radio = await within(pop).findByRole("radio", { name: /CodeMirror/ });
    expect(within(pop).getByRole("radio", { name: /Automatic/ })).toBeChecked();
    fireEvent.click(radio);
    expect(localStorage.getItem("sqlp.editor.engine")).toBe("codemirror");
    fireEvent.click(within(pop).getByRole("button", { name: "Reload editor now" }));
    expect(reload).toHaveBeenCalledTimes(1);
    fireEvent.click(within(pop).getByRole("switch", { name: "Inline results" }));
    expect(localStorage.getItem("sqlp.editor.inlineResults")).toBe("on");
    fireEvent.keyDown(pop, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editor settings" })).toBeNull());
    expect(btn).toHaveFocus();
  });

  it("every strip button has an accessible name", () => {
    render(<Host ctx={sqlCtx()} />);
    const strip = screen.getByRole("group", { name: "Editor tools" });
    expect(within(strip).getAllByRole("button").map((b) => b.textContent)).toEqual(["Schema", "History", "Tests", "Commands", "Settings"]);
  });
});

describe("shortcuts panel", () => {
  it("records a new key, refuses a taken one with the reason, saves and resets", () => {
    render(<ShortcutsPanel language="sql" />);
    fireEvent.click(screen.getByRole("button", { name: "Change the shortcut for Show or hide the schema tool" }));
    const rec = screen.getByRole("button", { name: /Press the new keys for Show or hide the schema tool/ });
    expect(rec).toHaveFocus();
    fireEvent.keyDown(rec, { key: "H", code: "KeyH", altKey: true, shiftKey: true });
    expect(screen.getByRole("status")).toHaveTextContent(/already bound to “Show or hide history”/);
    fireEvent.keyDown(rec, { key: "t", code: "KeyT", ctrlKey: true });
    expect(screen.getByRole("status")).toHaveTextContent(/belongs to the browser/);
    fireEvent.keyDown(rec, { key: "Y", code: "KeyY", altKey: true, shiftKey: true });
    expect(screen.getByRole("status")).toHaveTextContent("“Show or hide the schema tool” is now Alt+Shift+Y.");
    expect(JSON.parse(localStorage.getItem(SHORTCUTS_KEY)!)).toEqual({ "tool.schema": "Alt+Shift+Y" });
    fireEvent.click(screen.getByRole("button", { name: "Reset the shortcut for Show or hide the schema tool" }));
    expect(localStorage.getItem(SHORTCUTS_KEY)).toBeNull();
    // Editor and Debug Studio keys are listed too.
    expect(screen.getByRole("region", { name: "SQL editor" })).toHaveTextContent("Run selection");
    expect(screen.getByRole("region", { name: "Debug Studio" })).toHaveTextContent("Toggle a breakpoint at the caret");
  });
});
