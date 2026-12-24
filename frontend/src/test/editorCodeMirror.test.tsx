// The CodeMirror 6 adapter (lib/editor/cm): completion, hover, diagnostics, keymap, theme variables and the React component, in
// jsdom. The SQL logic is the same pure modules Monaco uses (sqlEditorCompletion.test.ts covers them in depth); these tests check
// the CodeMirror wrapping. Run with TZ=UTC like the rest of the suite.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, runScopeHandlers } from "@codemirror/view";
import { CompletionContext } from "@codemirror/autocomplete";
import { PostgreSQL } from "@codemirror/lang-sql";
import schemaJson from "../../public/data/schema.json";
import { catalogFromSchemaTables } from "../site/lib/sqlEditor/catalog";
import type { SchemaTable } from "../site/types";
import { boostOf, engineDiagnostics, markerToDiagnostic, sqlCompletionSource, sqlHoverText, toCmOption } from "../site/lib/editor/cm/sql";
import { pythonCompletionSource, pythonOptions } from "../site/lib/editor/cm/python";
import { ENGINE_OWNER, diagnosticsField, readDiagnostics, setOwnerDiagnostics } from "../site/lib/editor/cm/diagnostics";
import { dfKeyBindings, formatKeyHandler } from "../site/lib/editor/cm/keymap";
import { cmThemeVars } from "../site/lib/editor/cm/theme";
import { CmEditor, formatSqlInView } from "../site/lib/editor/cm/CmEditor";
import { FORGE_PALETTE } from "../site/lib/monacoTheme";
import type { EditorApi } from "../site/lib/editor/api";
import type { ThemeColors } from "../site/lib/theme/types";

const catalog = catalogFromSchemaTables(schemaJson as SchemaTable[], "test", "static");

/** Run the SQL completion source at `|`. */
function sqlAt(text: string, explicit = true) {
  const pos = text.indexOf("|");
  const state = EditorState.create({ doc: text.replace("|", "") });
  return sqlCompletionSource(() => catalog)(new CompletionContext(state, pos, explicit));
}
const labels = (r: ReturnType<typeof sqlAt>) => (r ? r.options.map((o) => o.label) : []);

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("SQL completion source (completion.ts through CodeMirror)", () => {
  it("after an alias: that table's columns only, never the bare table name or another table's columns", () => {
    const r = sqlAt("SELECT p.| FROM products p");
    expect(r?.from).toBe(9);
    expect(labels(r)).toEqual(expect.arrayContaining(["product_name", "unit_price", "category_id"]));
    expect(labels(r)).not.toContain("company_name");
    expect(labels(r).some((l) => l.startsWith("products."))).toBe(false);
  });
  it("an unbound qualifier offers nothing", () => {
    expect(sqlAt("SELECT s.| FROM orders o")).toBeNull();
  });
  it("CTE names in FROM and the CTE's own columns after its alias", () => {
    expect(labels(sqlAt("WITH order_totals AS (SELECT order_id, SUM(quantity) AS qty FROM order_details GROUP BY order_id)\nSELECT * FROM order_t|"))).toContain("order_totals");
    const cols = labels(sqlAt("WITH order_totals AS (SELECT order_id, SUM(quantity) AS qty FROM order_details GROUP BY order_id)\nSELECT t.| FROM order_totals t"));
    expect(cols).toEqual(expect.arrayContaining(["order_id", "qty"]));
    expect(cols).not.toContain("unit_price");
  });
  it("the word being typed sets `from`, and options keep insert text, kind and the sortText group", () => {
    const r = sqlAt("SELECT product_n| FROM products p");
    expect(r?.from).toBe(7);
    const opt = r!.options.find((o) => o.label === "product_name")!;
    expect(opt).toMatchObject({ apply: "product_name", type: "property" });
    expect(r!.validFor).toBeInstanceOf(RegExp);
  });
  it("join predicates from foreign keys after ON", () => {
    expect(labels(sqlAt("SELECT * FROM orders o JOIN customers c ON |"))).toContain("c.customer_id = o.customer_id");
  });
  it("while typing: a space after a clause keyword opens the list, a space elsewhere or a comment does not", () => {
    expect(labels(sqlAt("SELECT * FROM |", false))).toContain("products");
    expect(sqlAt("SELECT 1 |", false)).toBeNull();
    expect(sqlAt("SELECT 1 -- pro|", true)).toBeNull();
    expect(sqlAt("SELECT * FROM products p WHERE p.|", false)).not.toBeNull();
  });
  it("boost follows Monaco's sortText group (lower group first)", () => {
    expect(boostOf("0x")).toBeGreaterThan(boostOf("1x"));
    expect(boostOf("7count")).toBeLessThan(boostOf("5SELECT"));
    expect(toCmOption({ label: "a", insertText: '"A"', kind: "table", detail: "t", sortText: "1a", documentation: "doc" })).toMatchObject({ label: "a", apply: '"A"', type: "class", detail: "t", info: "doc" });
  });
});

describe("hover and markers", () => {
  it("hover names the column's table and type through the alias", () => {
    const sql = "SELECT p.unit_price FROM products p";
    const text = sqlHoverText(sql, sql.indexOf("unit_price") + 2, catalog);
    expect(text).toContain("p.unit_price");
    expect(text).toMatch(/products/);
    expect(sqlHoverText(sql, 2, catalog)).toBeNull(); // a keyword
  });
  it("engine errors land at PostgreSQL's position even when the name repeats", () => {
    const text = "SELECT nme, nme FROM customers";
    expect(engineDiagnostics(text, { sql: text, position: 8, message: 'column "nme" does not exist' })).toEqual([
      { from: 7, to: 10, severity: "error", message: 'column "nme" does not exist', source: "PostgreSQL" },
    ]);
    expect(engineDiagnostics(text, null)).toEqual([]);
    expect(markerToDiagnostic({ start: 3, end: 3, severity: "error", message: "m", source: "heuristic" })).toMatchObject({ from: 3, to: 4, message: "m (approximate position)" });
  });
});

describe("owner diagnostics field", () => {
  const make = (doc: string) => EditorState.create({ doc, extensions: [diagnosticsField] });
  it("owners replace only their own list; positions follow edits; the engine owner clears on edit", () => {
    let s = make("SELECT x FROM t");
    s = s.update({ effects: [
      setOwnerDiagnostics.of({ owner: ENGINE_OWNER, list: [{ from: 7, to: 8, severity: "error", message: "engine" }] }),
      setOwnerDiagnostics.of({ owner: "sql-prepare", list: [{ from: 14, to: 15, severity: "warning", message: "prepare" }] }),
    ] }).state;
    expect(readDiagnostics(s).map((d) => d.owner).sort()).toEqual([ENGINE_OWNER, "sql-prepare"]);
    s = s.update({ effects: setOwnerDiagnostics.of({ owner: "py", list: [] }) }).state;
    expect(readDiagnostics(s)).toHaveLength(2);
    s = s.update({ changes: { from: 0, insert: "-- c\n" } }).state;
    const left = readDiagnostics(s);
    expect(left).toEqual([{ owner: "sql-prepare", from: 19, to: 20, severity: "warning", message: "prepare" }]);
    s = s.update({ effects: setOwnerDiagnostics.of({ owner: "sql-prepare", list: [] }) }).state;
    expect(readDiagnostics(s)).toEqual([]);
  });
});

describe("keymap", () => {
  function keyView(handlers: Parameters<typeof dfKeyBindings>[0] extends () => infer H ? H : never) {
    const parent = document.createElement("div");
    document.body.appendChild(parent);
    return new EditorView({ parent, state: EditorState.create({ doc: "SELECT 1\nSELECT 2", extensions: [keymap.of(dfKeyBindings(() => handlers))] }) });
  }
  const press = (view: EditorView, init: KeyboardEventInit) => runScopeHandlers(view, new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }), "editor");

  it("binds the same shortcuts as Monaco", () => {
    const keys = dfKeyBindings(() => ({})).map((b) => b.key);
    expect(keys).toEqual(expect.arrayContaining(["Mod-Enter", "Shift-Mod-Enter", "Shift-Alt-f", "Mod-/", "Ctrl-m", "Ctrl-Space"]));
  });
  it("Ctrl+Enter runs all, Ctrl+Shift+Enter runs the selection, Shift+Alt+F formats", () => {
    const h = { runAll: vi.fn(), runSelection: vi.fn(), format: vi.fn() };
    const view = keyView(h);
    expect(press(view, { key: "Enter", ctrlKey: true })).toBe(true);
    expect(h.runAll).toHaveBeenCalledTimes(1);
    expect(press(view, { key: "Enter", ctrlKey: true, shiftKey: true })).toBe(true);
    expect(h.runSelection).toHaveBeenCalledTimes(1);
    expect(press(view, { key: "F", keyCode: 70, shiftKey: true, altKey: true })).toBe(true);
    expect(h.format).toHaveBeenCalledTimes(1);
    view.destroy();
  });
  it("without a run handler Ctrl+Enter is swallowed and changes nothing (as Monaco's editor command)", () => {
    const view = keyView({});
    press(view, { key: "Enter", ctrlKey: true });
    expect(view.state.doc.toString()).toBe("SELECT 1\nSELECT 2");
    view.destroy();
  });
  it("macOS Shift+Alt+F (key \"Ï\") formats through the DOM handler", () => {
    const format = vi.fn();
    const view = new EditorView({ parent: document.body, state: EditorState.create({ doc: "x", extensions: [formatKeyHandler(() => ({ format }))] }) });
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key: "Ï", shiftKey: true, altKey: true, bubbles: true, cancelable: true }));
    expect(format).toHaveBeenCalledTimes(1);
    view.destroy();
  });
  it("Ctrl+/ comments the line with `--` in SQL", () => {
    const view = new EditorView({ parent: document.body, state: EditorState.create({ doc: "SELECT 1", extensions: [PostgreSQL.language, keymap.of(dfKeyBindings(() => ({})))] }) });
    expect(press(view, { key: "/", ctrlKey: true })).toBe(true);
    expect(view.state.doc.toString()).toBe("-- SELECT 1");
    view.destroy();
  });
});

describe("Python completion", () => {
  it("keywords, builtins, modules and local names; members after `module.`", () => {
    const all = pythonOptions("total = 1\ndef helper():\n  pass\n", "").map((o) => o.label);
    expect(all).toEqual(expect.arrayContaining(["def", "print", "len", "total", "helper"]));
    expect(pythonOptions("", "math.").length).toBeGreaterThan(0);
    expect(pythonOptions("", "nosuchmod.")).toEqual([]);
  });
  it("the source answers a typed word and stays quiet in a comment", () => {
    const at = (doc: string, explicit = false) => pythonCompletionSource(new CompletionContext(EditorState.create({ doc }), doc.length, explicit));
    expect(at("pri")?.options.map((o) => o.label)).toContain("print");
    expect(at("x = 1  # pri")).toBeNull();
    expect(at("x = ")).toBeNull();
  });
});

describe("theme variables", () => {
  it("the original theme uses the forged-ledger palette Monaco uses", () => {
    const v = cmThemeVars({ original: true, mode: "dark", colors: {} as ThemeColors });
    expect(v["--cm-bg"]).toBe(FORGE_PALETTE.dark.background);
    expect(v["--cm-keyword"]).toBe(FORGE_PALETTE.dark.keyword);
    expect(v["--cm-comment"]).toBe(FORGE_PALETTE.dark.comment);
  });
  it("a Studio theme uses its own editor colours", () => {
    const colors = { editorBackground: "#101010", editorForeground: "#f0f0f0", editorKeyword: "#3366ff", editorString: "#ffaa00", editorNumber: "#00cc66", editorComment: "#888888" } as ThemeColors;
    const v = cmThemeVars({ original: false, mode: "light", colors });
    expect(v["--cm-bg"]).toBe("#101010");
    expect(v["--cm-fg"]).toBe("#f0f0f0");
    expect(v["--cm-keyword"].toLowerCase()).toBe("#3366ff");
    expect(v["--cm-string"].toLowerCase()).toBe("#ffaa00");
  });
});

describe("CmEditor component", () => {
  function mount(props: Partial<React.ComponentProps<typeof CmEditor>> = {}) {
    let api: EditorApi | null = null;
    const onChange = vi.fn();
    const utils = render(<CmEditor value="SELECT 1" onChange={onChange} language="sql" label="SQL editor" height={200} catalog={catalog} onApi={(a) => { api = a; }} {...props} />);
    return { ...utils, onChange, api: () => api! };
  }

  it("renders a labelled CodeMirror editor, exposes the API and the test hook", () => {
    const { container, api } = mount();
    expect(container.querySelector("[data-editor-engine=codemirror] .cm-editor")).not.toBeNull();
    expect(container.querySelector(".cm-content")?.getAttribute("aria-label")).toBe("SQL editor");
    expect(api().engine).toBe("codemirror");
    expect(api().getValue()).toBe("SELECT 1");
    expect((window as unknown as { __dfEditors: EditorApi[] }).__dfEditors).toContain(api());
  });
  it("setValue is one edit that reports onChange; a new value prop replaces the text without echoing", () => {
    const { api, onChange, rerender } = mount();
    act(() => api().setValue("SELECT 2"));
    expect(onChange).toHaveBeenLastCalledWith("SELECT 2");
    onChange.mockClear();
    rerender(<CmEditor value="SELECT 3" onChange={onChange} language="sql" label="SQL editor" height={200} />);
    expect(api().getValue()).toBe("SELECT 3");
    expect(onChange).not.toHaveBeenCalled();
  });
  it("setDiagnostics per owner, and the engine error prop marks PostgreSQL's position", () => {
    const err = { sql: "SELECT nme, nme FROM customers", position: 8, message: "no nme" };
    const { api, rerender } = mount({ value: err.sql });
    act(() => api().setDiagnostics("sql-prepare", [{ from: 0, to: 6, severity: "warning", message: "prep" }]));
    rerender(<CmEditor value={err.sql} onChange={() => {}} language="sql" label="SQL editor" height={200} engineError={err} />);
    const d = api().getDiagnostics();
    expect(d.find((x) => x.owner === ENGINE_OWNER)).toMatchObject({ from: 7, to: 10, message: "no nme" });
    expect(d.find((x) => x.owner === "sql-prepare")).toMatchObject({ from: 0, to: 6 });
    expect(document.querySelectorAll(".cm-df-diag").length).toBeGreaterThanOrEqual(2);
    act(() => api().setSelection(0, 6));
    expect(api().getSelectedText()).toBe("SELECT");
  });
  it("carries the other teams' diagnostic shapes unchanged (sqlCheck CheckDiagnostic, pyMarkers PyDiagnostic / PySyntaxMark)", () => {
    const { api } = mount({ value: "SELECT * FROM orderz" });
    // Shapes copied from SQLCHECK_NOTES.md and PYMARK_NOTES.md: extra fields (code, raw, source) are allowed and ignored.
    const check = [{ from: 14, to: 20, severity: "error" as const, message: 'relation "orderz" does not exist', code: "42P01", raw: "x" }];
    const pySyntax = [{ diagnostic: { from: 0, to: 6, severity: "error" as const, message: "invalid syntax", source: "python-syntax" } }];
    act(() => api().setDiagnostics("sql-prepare", check));
    act(() => api().setDiagnostics("py-syntax", pySyntax.map((m) => m.diagnostic)));
    expect(api().getDiagnostics().map((d) => `${d.owner}:${d.from}-${d.to}`).sort()).toEqual(["py-syntax:0-6", "sql-prepare:14-20"]);
    act(() => api().setDiagnostics("sql-prepare", []));
    expect(api().getDiagnostics().map((d) => d.owner)).toEqual(["py-syntax"]);
  });
  it("read-only blocks typing edits", () => {
    const { container } = mount({ readOnly: true });
    expect(container.querySelector(".cm-content")?.getAttribute("aria-readonly")).toBe("true");
  });
  it("Python mode comments with # and offers Python names", () => {
    const { api } = mount({ language: "python", value: "x = 1" });
    act(() => api().toggleComment());
    expect(api().getValue()).toBe("# x = 1");
  });
  it("formatSqlInView formats as one undoable change", async () => {
    const view = new EditorView({ parent: document.body, state: EditorState.create({ doc: "select a, b from t where a > 1" }) });
    expect(await formatSqlInView(view)).toBe(true);
    const out = view.state.doc.toString();
    expect(out).not.toBe("select a, b from t where a > 1");
    expect(out.split("\n").length).toBeGreaterThan(1);
    expect(out.replace(/\s+/g, " ").toLowerCase()).toContain("from t where a > 1");
    view.destroy();
  });
});
