// Python intelligence through Monaco (components/CodeEditor.tsx registerPython): completion, signature help and hover
// providers registered once, mapped from lib/pyIntel with Monaco ranges. Monaco itself is stubbed; the providers are real.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider } from "../contexts/ThemeContext";
import { __resetEngineChoice } from "../site/lib/editor/engine";
import { clearRuntimeColumns, setRuntimeColumns } from "../site/lib/pyIntel/runtimeColumns";

type Provider = Record<string, (...args: unknown[]) => unknown>;
const h = vi.hoisted(() => {
  const providers: Record<string, Provider[]> = { completion: [], signature: [], hover: [] };
  const monaco = {
    editor: { defineTheme() {}, setTheme() {} },
    languages: {
      CompletionItemKind: { Keyword: 17, Function: 1, Method: 0, Property: 9, Module: 8, Variable: 4, Class: 5, Field: 3 },
      CompletionTriggerKind: { Invoke: 0, TriggerCharacter: 1 },
      registerCompletionItemProvider: (_l: string, p: Provider) => { providers.completion.push(p); },
      registerSignatureHelpProvider: (_l: string, p: Provider) => { providers.signature.push(p); },
      registerHoverProvider: (_l: string, p: Provider) => { providers.hover.push(p); },
    },
  };
  return { providers, monaco };
});
vi.mock("@monaco-editor/react", () => ({
  default: (p: { beforeMount?: (m: unknown) => void }) => { p.beforeMount?.(h.monaco); return <div data-testid="monaco-stub">monaco</div>; },
}));
import CodeEditor from "../site/components/CodeEditor";

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;

afterEach(() => { cleanup(); __resetEngineChoice(); clearRuntimeColumns(); delete (window as { monaco?: unknown }).monaco; });

/** A minimal ITextModel over `text` (with `|` as the caret) and the caret position. */
function modelAt(marked: string) {
  const offset = marked.indexOf("|");
  const text = marked.replace("|", "");
  const lines = text.split("\n");
  const getPositionAt = (o: number) => {
    let ln = 0;
    while (ln < lines.length - 1 && o > lines[ln].length) { o -= lines[ln].length + 1; ln++; }
    return { lineNumber: ln + 1, column: o + 1 };
  };
  const model = {
    getValue: () => text,
    getOffsetAt: (p: { lineNumber: number; column: number }) => lines.slice(0, p.lineNumber - 1).reduce((n, l) => n + l.length + 1, 0) + p.column - 1,
    getPositionAt,
  };
  return { model, pos: getPositionAt(offset) };
}

async function mountPython() {
  (window as { monaco?: unknown }).monaco = { editor: {} };
  render(<ThemeProvider><CodeEditor value="" onChange={() => {}} label="Python code" language="python" docKey="main.py" /></ThemeProvider>);
  expect(await screen.findByTestId("monaco-stub")).toBeInTheDocument();
}

describe("Monaco Python providers", () => {
  it("register once, and answer completion, signature help and hover", async () => {
    await mountPython();
    cleanup();
    await mountPython();
    expect(h.providers.completion).toHaveLength(1);
    expect(h.providers.signature).toHaveLength(1);
    expect(h.providers.hover).toHaveLength(1);
    const [completion] = h.providers.completion;
    const [signature] = h.providers.signature;
    const [hover] = h.providers.hover;

    // Members after a known DataFrame, with a range covering the typed word.
    const m1 = modelAt("import pandas as pd\ndf = pd.read_csv('a.csv')\ndf.dro|");
    const r1 = await completion.provideCompletionItems(m1.model, m1.pos, { triggerKind: 0 }) as { suggestions: { label: string; kind: number; range: { startColumn: number; endColumn: number } }[] };
    const drop = r1.suggestions.find((s) => s.label === "dropna");
    expect(drop?.kind).toBe(0);
    expect(drop?.range).toMatchObject({ startColumn: 4, endColumn: 7 });

    // A trigger character never opens the plain-name list.
    const m2 = modelAt("x = (|");
    expect((await completion.provideCompletionItems(m2.model, m2.pos, { triggerKind: 1, triggerCharacter: "[" }) as { suggestions: unknown[] }).suggestions).toEqual([]);

    // Runtime columns from the recorded run (the stub never mounts a model, so the newest record is used).
    setRuntimeColumns("main.py", { df: ["city"] });
    const m3 = modelAt("import pandas as pd\ndf = pd.read_csv('a.csv')\ndf['|");
    const r3 = await completion.provideCompletionItems(m3.model, m3.pos, { triggerKind: 1, triggerCharacter: "'" }) as { suggestions: { label: string; detail: string }[] };
    expect(r3.suggestions.map((s) => s.label)).toEqual(["city"]);
    expect(r3.suggestions[0].detail).toBe("column · from your last run");

    const m4 = modelAt("import pandas as pd\npd.merge(a, b, |");
    const s4 = await signature.provideSignatureHelp(m4.model, m4.pos) as { value: { signatures: { label: string; parameters: { label: [number, number] }[] }[]; activeParameter: number } };
    const sg = s4.value.signatures[0];
    const [a, b] = sg.parameters[s4.value.activeParameter].label;
    expect(sg.label.slice(a, b)).toBe("how='inner'");
    expect(await signature.provideSignatureHelp(modelAt("x = 1|").model, modelAt("x = 1|").pos)).toBeNull();

    const m5 = modelAt("def f(x):\n    '''Doubles *x*.'''\n    return 2 * x\nf|(3)");
    const h5 = await hover.provideHover(m5.model, m5.pos) as { contents: { value: string }[]; range: { startLineNumber: number } };
    expect(h5.contents.map((c) => c.value)).toEqual(["`def f(x)`", "Doubles \\*x\\*\\."]);
    expect(h5.range.startLineNumber).toBe(4);
  });
});
