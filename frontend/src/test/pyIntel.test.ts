import { afterEach, describe, expect, it } from "vitest";
import { analyze, namesAt, resolve } from "../site/lib/pyIntel/scope";
import { pyCompletionsAt } from "../site/lib/pyIntel/complete";
import { pySignatureAt } from "../site/lib/pyIntel/signature";
import { pyHoverAt } from "../site/lib/pyIntel/hover";
import { tokenize } from "../site/lib/pyIntel/tokens";
import { clearRuntimeColumns, columnsFromProbe, columnsFromVariables, getRuntimeColumns, setRuntimeColumns } from "../site/lib/pyIntel/runtimeColumns";
import type { DataProbeResult } from "../site/lib/visual/dataframe";

/** Caret marker: the text with `|` removed and the caret offset. */
const at = (s: string) => ({ src: s.replace("|", ""), pos: s.indexOf("|") });
const names = (s: string) => { const { src, pos } = at(s); return namesAt(analyze(src), pos).map((b) => b.name); };
const labels = (s: string, runtime?: Record<string, string[]>) => { const { src, pos } = at(s); return pyCompletionsAt(src, pos, { runtime })?.items.map((i) => i.label) ?? null; };
const sig = (s: string) => { const { src, pos } = at(s); return pySignatureAt(src, pos); };
const hover = (s: string, runtime?: Record<string, string[]>) => { const { src, pos } = at(s); return pyHoverAt(src, pos, { runtime })?.lines ?? null; };

afterEach(() => clearRuntimeColumns());

describe("tokenizer", () => {
  it("keeps strings, comments and brackets apart and survives unterminated strings", () => {
    const t = tokenize('x = "a # b"  # real\ny = f(1,\n  2)\nz = "open');
    expect(t.tokens.filter((k) => k.kind === "comment").map((k) => k.text)).toEqual(["# real"]);
    expect(t.lines).toHaveLength(3);
    expect(t.tokens[t.tokens.length - 1]).toMatchObject({ kind: "string", closed: false });
  });
  it("triple-quoted strings span lines", () => {
    const t = tokenize('s = """a\nb"""\nk = 1');
    expect(t.lines).toHaveLength(2);
    expect(t.tokens.find((k) => k.kind === "string")?.text).toBe('"""a\nb"""');
  });
});

describe("scope", () => {
  it("module globals defined above the caret, not below", () => {
    const n = names("a = 1\n|\nb = 2");
    expect(n).toContain("a");
    expect(n).not.toContain("b");
  });
  it("function parameters and locals are visible inside the function only", () => {
    const src = "def f(x, y=2, *args, **kw):\n    z = x\n    |\nw = 1\n";
    expect(names(src)).toEqual(expect.arrayContaining(["x", "y", "args", "kw", "z", "f"]));
    expect(names("def f(x):\n    z = x\nq = |")).not.toContain("z");
    expect(names("def f(x):\n    z = x\nq = |")).not.toContain("x");
  });
  it("inner names shadow outer ones", () => {
    const { src, pos } = at("x = 'module'\ndef f(x):\n    return |x\n");
    const b = resolve(analyze(src), "x", pos);
    expect(b?.kind).toBe("parameter");
    const { src: s2, pos: p2 } = at("x = 'module'\ndef f(y):\n    return |x\n");
    expect(resolve(analyze(s2), "x", p2)?.kind).toBe("variable");
  });
  it("module functions defined below are callable from inside a function", () => {
    expect(names("def main():\n    |\ndef helper():\n    pass\n")).toContain("helper");
  });
  it("a class body is not visible from its methods", () => {
    const src = "class A:\n    k = 1\n    def m(self):\n        |\n";
    const n = names(src);
    expect(n).toContain("self");
    expect(n).not.toContain("k");
    expect(names("class A:\n    k = 1\n    |\n")).toContain("k");
  });
  it("comprehension variables stay inside their brackets", () => {
    expect(names("ys = [v * 2 for v in range(3) if |]")).toContain("v");
    expect(names("ys = [v for v in range(3)]\n|")).not.toContain("v");
  });
  it("loop, with, except, walrus and lambda bindings", () => {
    const n = names("for i, (a, b) in pairs:\n    pass\nwith open(p) as fh:\n    pass\ntry:\n    pass\nexcept ValueError as err:\n    pass\nif (m := 3):\n    pass\n|");
    expect(n).toEqual(expect.arrayContaining(["i", "a", "b", "fh", "err", "m"]));
    expect(names("f = lambda q, r: q + |")).toEqual(expect.arrayContaining(["q", "r"]));
  });
  it("attribute and subscript targets are not new names", () => {
    const n = names("obj.attr = 1\nd['k'] = 2\n|");
    expect(n).not.toContain("attr");
    expect(n).not.toContain("k");
  });
  it("import aliases", () => {
    const a = analyze("import pandas as pd\nimport numpy as np, os.path\nfrom collections import Counter as C, deque\n");
    const imp = a.module.bindings.map((b) => [b.name, b.module, b.member ?? null]);
    expect(imp).toEqual([["pd", "pandas", null], ["np", "numpy", null], ["os", "os", null], ["C", "collections", "Counter"], ["deque", "collections", "deque"]]);
  });
  it("never throws on any prefix of a real program (typing it character by character), and stays fast", () => {
    const program = [
      "import pandas as pd", "import numpy as np", "from collections import Counter as C", "",
      "def load(path: str, *, sep=',') -> pd.DataFrame:", "    \"\"\"Read the file.\"\"\"", "    df = pd.read_csv(path, sep=sep)",
      "    return df.dropna(subset=['a']).rename(columns={'a': 'b'})", "",
      "class Report:", "    def __init__(self, df, title='x'):", "        self.df = df", "    def top(self, n=3):",
      "        return self.df.sort_values('b', ascending=False).head(n)", "",
      "frame = load('data.csv')", "totals = frame.groupby('b').agg(total=('c', 'sum'))", "arr = np.arange(12).reshape(3, 4).T",
      "words = [w.lower() for w in frame['name'] if w]", "f = lambda x, y=1: x + y  # comment with 'quote",
      "print(f\"{len(words)} rows\", sep='')",
    ].join("\n");
    const t0 = performance.now();
    for (let n = 0; n <= program.length; n++) {
      const s = program.slice(0, n);
      const a = analyze(s);
      expect(() => { namesAt(a, n); pyCompletionsAt(s, n, { analysis: a }); pySignatureAt(s, n, { analysis: a }); pyHoverAt(s, Math.max(0, n - 1), { analysis: a }); }).not.toThrow();
    }
    // One analysis of a 3,000-line file stays well under a frame budget on a laptop (loose bound for slow CI).
    const big = Array.from({ length: 150 }, () => program).join("\n");
    const t1 = performance.now();
    const a = analyze(big);
    pyCompletionsAt(big, big.length, { analysis: a });
    expect(performance.now() - t1).toBeLessThan(1500);
    expect(t1 - t0).toBeGreaterThan(0);
  });
  it("never throws on incomplete code", () => {
    for (const s of ["def f(", "class", "x = [1, 2", "for in", "import", "from x import (", "lambda", 'print("', "df.groupby(", "@", "  \n\t)", ")))"]) {
      expect(() => { const a = analyze(s); namesAt(a, s.length); pyCompletionsAt(s, s.length); pySignatureAt(s, s.length); pyHoverAt(s, s.length); }).not.toThrow();
    }
  });
});

describe("completion", () => {
  it("names in scope, keywords and built-ins in general context", () => {
    const l = labels("total = 1\ndef helper(arg):\n    a|");
    expect(l).toEqual(expect.arrayContaining(["total", "helper", "arg", "and", "abs", "print"]));
  });
  it("pandas members only after a known pandas alias", () => {
    expect(labels("import pandas as pd\npd.|")).toEqual(expect.arrayContaining(["DataFrame", "read_csv", "concat", "merge"]));
    expect(labels("pd.|")).toBeNull();
    expect(labels("import numpy as pd\npd.|")).not.toContain("read_csv");
  });
  it("DataFrame members only after a variable built by a known call", () => {
    const l = labels("import pandas as pd\ndf = pd.read_csv('a.csv')\ndf.|");
    expect(l).toEqual(expect.arrayContaining(["dropna", "fillna", "merge", "groupby", "pivot_table", "melt", "loc", "iloc", "query", "assign", "sort_values", "astype", "value_counts", "describe"]));
    expect(labels("df = load()\ndf.|")).toBeNull();
    expect(labels("import pandas as pd\ndf = pd.DataFrame({'a': [1]})\ng = df.groupby('a')\ng.|")).toEqual(expect.arrayContaining(["agg", "size", "transform"]));
    expect(labels("import pandas as pd\ndf = pd.read_csv('a')\ndf['x'].str.|")).toContain("contains");
    expect(labels("import pandas as pd\ndf = pd.read_csv('a')\ndf = df.dropna()\ndf.|")).toContain("head");
  });
  it("NumPy members and ndarray methods", () => {
    expect(labels("import numpy as np\nnp.|")).toEqual(expect.arrayContaining(["array", "reshape", "transpose", "arange", "zeros"]));
    expect(labels("import numpy as np\na = np.arange(6).reshape(2, 3)\na.|")).toEqual(expect.arrayContaining(["T", "reshape", "sum", "shape"]));
    expect(labels("import numpy as np\nnp.random.|")).toContain("default_rng");
  });
  it("stdlib module members, with or without the import (older behaviour)", () => {
    expect(labels("import math\nmath.|")).toContain("sqrt");
    expect(labels("json.|")).toContain("loads");
  });
  it("runtime columns only when recorded, labelled as from the last run", () => {
    const src = "import pandas as pd\ndf = pd.read_csv('a.csv')\ndf[\"|";
    expect(labels(src)).toBeNull();
    const { src: s, pos } = at(src);
    const r = pyCompletionsAt(s, pos, { runtime: { df: ["city", "total sales"] } });
    expect(r?.items.map((i) => i.label)).toEqual(["city", "total sales"]);
    expect(r?.items[0].detail).toBe("column · from your last run");
    // `df.<col>` only for valid identifiers.
    const dot = labels("import pandas as pd\ndf = pd.read_csv('a.csv')\ndf.|", { df: ["city", "total sales"] });
    expect(dot).toContain("city");
    expect(dot).not.toContain("total sales");
    // Not offered for a variable the current code does not assign.
    expect(labels("x = 1\nother[\"|", { other: ["a"] })).toBeNull();
  });
  it("literal DataFrame dict keys, labelled as from this code", () => {
    const { src, pos } = at("import pandas as pd\ndf = pd.DataFrame({'name': ['a'], \"age\": [1]})\ndf['|");
    const r = pyCompletionsAt(src, pos);
    expect(r?.items.map((i) => i.label)).toEqual(["name", "age"]);
    expect(r?.items[0].detail).toBe("column · from this code");
    expect(labels("import pandas as pd\ndf = pd.DataFrame({'name': ['a']})\ndf[|")).toEqual(['"name"']);
  });
  it("nothing in comments or plain strings", () => {
    expect(labels("x = 1  # pri|")).toBeNull();
    expect(labels("s = 'pri|'")).toBeNull();
  });
  it("import lines list modules", () => {
    expect(labels("import |")).toEqual(expect.arrayContaining(["pandas", "numpy", "json"]));
  });
});

describe("signature help", () => {
  it("built-in with the active parameter", () => {
    const s = sig("print('a', |");
    expect(s?.label.startsWith("print(")).toBe(true);
    expect(s?.params[s.active].label).toBe("*values");
    expect(sig("sorted(xs, |)")?.active).toBe(1);
    expect(sig("sorted(xs, reverse=|)")?.params[sig("sorted(xs, reverse=|)")!.active].label).toBe("reverse=False");
  });
  it("commas inside nested brackets do not move the active parameter", () => {
    expect(sig("sorted([1, 2, 3], |")?.active).toBe(1);
    expect(sig("sorted([1, 2|")?.active).toBe(0);
  });
  it("curated pandas calls on an alias and on a DataFrame", () => {
    const s = sig("import pandas as pd\npd.merge(a, b, how=|");
    expect(s?.label).toMatch(/^pandas\.merge\(left, right, how='inner'/);
    expect(s?.params[s.active].label).toBe("how='inner'");
    expect(s?.source).toBe("pandas");
    const d = sig("import pandas as pd\ndf = pd.read_csv('x')\ndf.sort_values(|");
    expect(d?.label).toMatch(/^DataFrame\.sort_values\(by/);
    expect(d?.active).toBe(0);
  });
  it("the learner's own def and class", () => {
    const s = sig("def area(w, h=1):\n    '''Area of a box.'''\n    return w * h\narea(2, |");
    expect(s?.label).toBe("area(w, h=1)");
    expect(s?.active).toBe(1);
    expect(s?.doc).toBe("Area of a box.");
    expect(s?.source).toBe("your code");
    expect(sig("class P:\n    def __init__(self, x, y):\n        pass\nP(1, |")?.label).toBe("P(x, y)");
  });
  it("none outside a call, for unknown callees, and for a def's own parameter list", () => {
    expect(sig("x = (1, |")).toBeNull();
    expect(sig("mystery(|")).toBeNull();
    expect(sig("def f(a, |")).toBeNull();
    expect(sig("print(1)|")).toBeNull();
  });
});

describe("hover", () => {
  it("built-in and pandas member docs", () => {
    expect(hover("le|n(x)")?.[0]).toBe("`len(obj) -> int`");
    const h = hover("import pandas as pd\ndf = pd.read_csv('x')\ndf.drop|na()");
    expect(h?.[0]).toMatch(/^`DataFrame\.dropna\(/);
    expect(h?.[1]).toMatch(/missing/);
  });
  it("own function: signature and first docstring line", () => {
    const h = hover('def total(xs, start=0):\n    """Sum of xs.\n\n    More text."""\n    return sum(xs)\nto|tal([1])');
    expect(h).toEqual(["`def total(xs, start=0)`", "Sum of xs."]);
  });
  it("variable: assigned on line N (the binding visible at that point)", () => {
    expect(hover("a = 1\nb = 2\na = 3\nprint(|a)")?.[1]).toBe("Assigned on line 3.");
    expect(hover("a = 1\nprint(|a)\na = 3")?.[1]).toBe("Assigned on line 1.");
    expect(hover("import pandas as pd\ndf = pd.read_csv('x')\nd|f")).toEqual(expect.arrayContaining(["Assigned on line 2.", "Built by a call that returns a DataFrame."]));
  });
  it("import and parameter", () => {
    expect(hover("import numpy as np\nn|p.zeros(3)")?.[0]).toBe("`import numpy as np`");
    expect(hover("def f(rate):\n    return ra|te")?.[1]).toBe("Parameter of `f()` (line 1).");
  });
  it("runtime columns show in a variable's hover", () => {
    expect(hover("import pandas as pd\ndf = pd.read_csv('x')\nd|f", { df: ["a", "b"] })).toContain("Columns from your last run: `a, b`.");
  });
  it("nothing on keywords, strings or unknown attributes", () => {
    expect(hover("i|f x: pass")).toBeNull();
    expect(hover("s = 'he|llo'")).toBeNull();
    expect(hover("thing.wh|at")).toBeNull();
  });
});

describe("runtime columns store", () => {
  it("set / get by document, newest as fallback, empty forgets", () => {
    expect(getRuntimeColumns()).toBeNull();
    setRuntimeColumns("a.py", { df: ["x", "x", "y"], "bad name": ["z"] });
    setRuntimeColumns("b.py", { other: ["k"] });
    expect(getRuntimeColumns("a.py")).toEqual({ df: ["x", "y"] });
    expect(getRuntimeColumns()).toEqual({ other: ["k"] });
    expect(getRuntimeColumns("missing")).toEqual({ other: ["k"] });
    setRuntimeColumns("b.py", {});
    expect(getRuntimeColumns()).toEqual({ df: ["x", "y"] });
  });
  it("reads DataFrame columns from debug variables and the data probe", () => {
    expect(columnsFromVariables([
      { name: "df", type: "DataFrame", value: "", data: { kind: "dataframe", shape: [2, 2], columns: ["a", "b"], truncated: false } },
      { name: "s", type: "Series", value: "", data: { kind: "series", shape: [2], columns: ["a"], truncated: false } },
      { name: "n", type: "int", value: "1" },
    ])).toEqual({ df: ["a", "b"] });
    const probe = { finals: { out: { k: "df", r: "", cols: ["a"], colNames: ["a", "b", "c"] }, n: { k: "int", r: "1" } }, stages: [{ assignedTo: "mid", output: { k: "df", r: "", cols: ["q"] } }] } as unknown as DataProbeResult;
    expect(columnsFromProbe(probe)).toEqual({ mid: ["q"], out: ["a", "b", "c"] });
    expect(columnsFromProbe(null)).toEqual({});
  });
});
