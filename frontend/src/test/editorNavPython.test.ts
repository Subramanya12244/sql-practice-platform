// Python navigation model (lib/pyNavigation.ts): definitions, references and the outline for module-level functions, classes and
// variables, function-local names, parameters, comprehensions, lambdas, imports and global declarations.
import { describe, expect, it } from "vitest";
import { definitionAt, referencesAt, symbols } from "../site/lib/pyNavigation";

function at(text: string, word: string, n = 0): number {
  const hits = [...text.matchAll(new RegExp(`(?<![\\w.])${word}(?!\\w)`, "g"))];
  if (!hits[n]) throw new Error(`no occurrence ${n} of ${word}`);
  return hits[n].index!;
}
const lines = (text: string, off: number) => referencesAt(text, off).map((r) => `${r.line}${r.isDefinition ? "*" : ""}`);

const SRC = [
  "import numpy as np",            // 1
  "from math import sqrt, pi as PI", // 2
  "",                              // 3
  "LIMIT = 10",                    // 4
  "",                              // 5
  "class Shape:",                  // 6
  "    sides = 0",                 // 7
  "    def area(self, scale=LIMIT):", // 8
  "        total = sides_of(self) * scale", // 9
  "        return total",          // 10
  "",                              // 11
  "def sides_of(shape):",          // 12
  "    total = 0",                 // 13
  "    for i, (a, b) in enumerate([]):", // 14
  "        total += a",            // 15
  "    squares = [total * k for k in range(3)]", // 16
  "    f = lambda total: total + 1", // 17
  "    return total + LIMIT + sqrt(PI)", // 18
  "",                              // 19
  "result = sides_of(Shape())",    // 20
  "print(result, np.pi, sep=', ')", // 21
].join("\n");

describe("definitionAt", () => {
  it("module-level functions, classes, variables and imports", () => {
    expect(definitionAt(SRC, at(SRC, "sides_of", 2))).toMatchObject({ name: "sides_of", kind: "function", line: 12 });
    expect(definitionAt(SRC, at(SRC, "Shape", 1))).toMatchObject({ kind: "class", line: 6 });
    expect(definitionAt(SRC, at(SRC, "LIMIT", 2))).toMatchObject({ kind: "variable", line: 4 });
    expect(definitionAt(SRC, at(SRC, "np", 1))).toMatchObject({ kind: "import", line: 1 });
    expect(definitionAt(SRC, at(SRC, "PI", 1))).toMatchObject({ kind: "import", line: 2 });
    expect(definitionAt(SRC, at(SRC, "sqrt", 1))).toMatchObject({ kind: "import", line: 2 });
  });

  it("function-local names, parameters and the nearest binding before the use", () => {
    expect(definitionAt(SRC, at(SRC, "scale", 1))).toMatchObject({ kind: "parameter", line: 8 });
    expect(definitionAt(SRC, at(SRC, "total", 1))).toMatchObject({ line: 9 }); // `return total` in area
    // In sides_of, `return total` (line 18) → the augmented assignment on line 15 is the nearest binding before it.
    const ret = SRC.indexOf("return total + LIMIT");
    expect(definitionAt(SRC, ret + 7)).toMatchObject({ line: 15 });
    expect(definitionAt(SRC, at(SRC, "a", 1))).toMatchObject({ line: 14 });
  });

  it("comprehension and lambda variables are their own scope", () => {
    const k = SRC.indexOf("total * k") + 8;
    expect(definitionAt(SRC, k)).toMatchObject({ name: "k", line: 16 });
    const lamUse = SRC.indexOf("total + 1");
    expect(definitionAt(SRC, lamUse)).toMatchObject({ kind: "parameter", line: 17 });
    // The comprehension body still sees the function's `total`.
    expect(definitionAt(SRC, SRC.indexOf("[total") + 1)?.line).not.toBe(17);
  });

  it("class bodies are not visible from methods; attributes and keyword arguments are not names", () => {
    const src = "x = 1\nclass A:\n    x = 2\n    y = x\n    def m(self):\n        return x\n";
    expect(definitionAt(src, src.indexOf("y = x") + 4)?.line).toBe(3);
    expect(definitionAt(src, src.indexOf("return x") + 7)?.line).toBe(1);
    expect(definitionAt(SRC, SRC.indexOf("np.pi") + 3)).toBeNull();
    expect(definitionAt(SRC, SRC.indexOf("sep="))).toBeNull();
    expect(definitionAt(SRC, at(SRC, "print"))).toBeNull(); // builtin
  });

  it("global declarations bind at module level; strings and comments are ignored", () => {
    const src = "count = 0\ndef inc():\n    global count\n    count += 1\n    s = 'count' # count\n    return count\n";
    expect(definitionAt(src, src.indexOf("return count") + 7)?.line).toBe(1);
    expect(definitionAt(src, src.indexOf("'count'") + 2)).toBeNull();
    expect(definitionAt(src, src.indexOf("# count") + 3)).toBeNull();
  });

  it("with/except/walrus targets and triple-quoted strings", () => {
    const src = 'with open("f") as fh:\n    data = fh.read()\ntry:\n    pass\nexcept ValueError as err:\n    print(err)\nif (n := 10) > 5:\n    print(n)\n"""\nn = 99\n"""\n';
    expect(definitionAt(src, src.indexOf("fh.read"))?.line).toBe(1);
    expect(definitionAt(src, src.indexOf("print(err)") + 6)?.line).toBe(5);
    expect(definitionAt(src, src.indexOf("print(n)") + 6)?.line).toBe(7);
  });

  it("half-typed code never throws", () => {
    for (const s of ["def f(", "class", "x = [i for i in", "'''open", "lambda", ")))", "@deco\n"]) {
      expect(() => { definitionAt(s, s.length); referencesAt(s, 1); symbols(s); }).not.toThrow();
    }
  });
});

describe("referencesAt", () => {
  it("a module function: its definition and every call", () => {
    expect(lines(SRC, at(SRC, "sides_of", 0))).toEqual(["9", "12*", "20"]);
  });

  it("a local stays in its function; the lambda parameter is separate", () => {
    const off = SRC.indexOf("total = 0");
    expect(lines(SRC, off)).toEqual(["13*", "15*", "16", "18"]);
    expect(lines(SRC, SRC.indexOf("total + 1"))).toEqual(["17*", "17"]);
  });

  it("nothing for keywords or attributes", () => {
    expect(referencesAt(SRC, SRC.indexOf("return"))).toEqual([]);
    expect(referencesAt(SRC, SRC.indexOf("np.pi") + 3)).toEqual([]);
  });
});

describe("symbols", () => {
  it("outline: imports, variables, classes with methods, functions", () => {
    expect(symbols(SRC).map((s) => `${s.depth}:${s.kind}:${s.name}${s.container ? `<${s.container}` : ""}@${s.line}`)).toEqual([
      "0:import:np@1",
      "0:import:sqrt@2",
      "0:import:PI@2",
      "0:variable:LIMIT@4",
      "0:class:Shape@6",
      "1:method:area<Shape@8",
      "0:function:sides_of@12",
      "0:variable:result@20",
    ]);
  });

  it("nested functions carry their container and depth", () => {
    const s = symbols("def outer():\n    def inner():\n        pass\n    return inner\n");
    expect(s.map((x) => `${x.depth}:${x.name}${x.container ? `<${x.container}` : ""}`)).toEqual(["0:outer", "1:inner<outer"]);
  });
});
