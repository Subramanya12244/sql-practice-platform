// @vitest-environment node
// Python error markers (audit A-19): the pure mapping from Python's error positions to editor ranges and offsets, and the worker's
// Python probe run under real CPython. Expected positions were checked against Pyodide 0.29.5 (CPython 3.13) in Node.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  errorMarkOf, learnerFileOf, locationToDiagnostic, locationToRange, offsetsToRange, pickErrorLocation, pyLines, pyMarkerMessage,
  rangeToOffsets, syntaxToLocation, toUtf16Col, type PyErrorLocation, type PyRawErrorInfo,
} from "../site/lib/pyMarkers";
import { PY_MARKER_PROBE } from "../site/lib/pyMarkerProbe";

const RUN = "/tmp/run-abc123";
const loc = (o: Partial<PyErrorLocation>): PyErrorLocation => ({ file: null, line: 1, endLine: null, col: null, endCol: null, unit: "utf8", kind: "runtime", ...o });
/** The text a range covers (single-line ranges). */
const cover = (src: string, r: { line: number; col: number; endLine: number; endCol: number } | null) => (r ? pyLines(src)[r.line - 1].text.slice(r.col - 1, r.endCol - 1) : null);

describe("toUtf16Col", () => {
  it("converts UTF-8 byte columns: ASCII, 2-byte, 3-byte and 4-byte (surrogate pair) characters", () => {
    expect(toUtf16Col("abc", 2, "utf8")).toBe(2);
    expect(toUtf16Col('x["é"] + 1', 6, "utf8")).toBe(5); // é is 2 bytes, 1 UTF-16 unit
    expect(toUtf16Col("€€x", 6, "utf8")).toBe(2); // € is 3 bytes
    expect(toUtf16Col('s = "😀😀" + 1', 18, "utf8")).toBe(14); // 😀 is 4 bytes, 2 UTF-16 units
  });
  it("converts code-point columns (SyntaxError offsets): an astral character is one code point but two UTF-16 units", () => {
    expect(toUtf16Col("😀 = 1", 1, "codepoint")).toBe(2);
    expect(toUtf16Col("é = 1 ; ü ü", 10, "codepoint")).toBe(10);
  });
  it("counts a tab as one column, clamps past the end, and rounds a byte inside a character down", () => {
    expect(toUtf16Col("\treturn x", 1, "utf8")).toBe(1);
    expect(toUtf16Col("ab", 99, "utf8")).toBe(2);
    expect(toUtf16Col("é", 1, "utf8")).toBe(0);
    expect(toUtf16Col("abc", -1, "utf8")).toBe(0);
  });
});

describe("pickErrorLocation: which frame and which file", () => {
  const frame = (filename: string, line: number, col = 0, endCol = 1, own?: boolean) => ({ filename, line, endLine: line, col, endCol, own });
  it("the deepest learner frame wins; Pyodide and library frames are ignored", () => {
    const info: PyRawErrorInfo = { frames: [frame("/lib/python313.zip/_pyodide/_base.py", 597), frame("<exec>", 5, 8, 12), frame("<exec>", 2, 11, 22), frame("/lib/python3.13/json/decoder.py", 355)] };
    expect(pickErrorLocation(info)).toEqual(loc({ line: 2, endLine: 2, col: 11, endCol: 22 }));
  });
  it("maps a frame under the run directory to the workspace file (also in a folder), and the code that was run to null", () => {
    const info: PyRawErrorInfo = { frames: [frame("<exec>", 2, 0, 12), frame(`${RUN}/pkg/mod.py`, 2, 11, 16)] };
    expect(pickErrorLocation(info, { runDir: RUN, files: ["solution.py", "pkg/mod.py"] })?.file).toBe("pkg/mod.py");
    expect(learnerFileOf("<exec>", { runDir: RUN })).toBeNull();
    expect(learnerFileOf(`${RUN}/helpers.py`, { runDir: `${RUN}/` })).toBe("helpers.py");
  });
  it("a path under the run directory that is not a workspace file, or escapes it, is not learner code", () => {
    expect(learnerFileOf(`${RUN}/site-packages/x.py`, { runDir: RUN, files: ["solution.py"] })).toBeUndefined();
    expect(learnerFileOf(`${RUN}/../etc/x.py`, { runDir: RUN })).toBeUndefined();
    expect(learnerFileOf("/tmp/run-other/helpers.py", { runDir: RUN })).toBeUndefined();
    expect(learnerFileOf(`${RUN}/helpers.py`, {})).toBeUndefined(); // no run directory known
    const info: PyRawErrorInfo = { frames: [frame("<exec>", 1, 0, 4), frame(`${RUN}/vendored.py`, 9)] };
    expect(pickErrorLocation(info, { runDir: RUN, files: ["solution.py"] })?.line).toBe(1);
  });
  it("in the tests phase an \"<exec>\" frame that is not the learner's (own: false) is skipped", () => {
    const info: PyRawErrorInfo = { frames: [frame("<exec>", 3, 0, 9, false), frame("<exec>", 2, 11, 16, true), frame("<exec>", 7, 4, 10, false)] };
    expect(pickErrorLocation(info, { phase: "tests" })?.line).toBe(2);
    expect(pickErrorLocation({ frames: [frame("<exec>", 1, 0, 6, false)] }, { phase: "tests" })).toBeNull();
  });
  it("a SyntaxError uses its own position (code points); in the tests phase an \"<exec>\" SyntaxError is the tests' and is ignored", () => {
    const info: PyRawErrorInfo = { syntax: { filename: "<exec>", line: 1, offset: 5, endLine: 1, endOffset: 0 }, frames: [frame("/lib/python313.zip/_pyodide/_base.py", 411)] };
    expect(pickErrorLocation(info)).toEqual(loc({ line: 1, endLine: 1, col: 4, endCol: null, unit: "codepoint", kind: "syntax" }));
    expect(pickErrorLocation(info, { phase: "tests" })).toBeNull();
  });
  it("a SyntaxError in an imported workspace file marks that file", () => {
    const info: PyRawErrorInfo = { syntax: { filename: `${RUN}/helpers.py`, line: 1, offset: 8, endLine: 1, endOffset: 9 }, frames: [frame("<exec>", 1, 0, 14)] };
    expect(pickErrorLocation(info, { runDir: RUN, files: ["helpers.py"], phase: "tests" })).toMatchObject({ file: "helpers.py", col: 7, endCol: 8, kind: "syntax" });
  });
  it("a SyntaxError raised by compile() of a string falls back to the learner frame that called it", () => {
    const info: PyRawErrorInfo = { syntax: { filename: "<string>", line: 1, offset: 3 }, frames: [frame("<exec>", 4, 0, 18)] };
    expect(pickErrorLocation(info)).toMatchObject({ line: 4, kind: "runtime" });
  });
  it("missing or nonsense positions degrade to null fields, never to a wrong range", () => {
    expect(pickErrorLocation(null)).toBeNull();
    expect(pickErrorLocation({ frames: [{ filename: "<exec>", line: null }] })).toBeNull();
    expect(pickErrorLocation({ frames: [{ filename: "<exec>", line: 3, endLine: 2, col: -1, endCol: null }] })).toEqual(loc({ line: 3 }));
    expect(syntaxToLocation({ filename: "<exec>", line: 2, offset: 0, endLine: 2, endOffset: -1 }, null)).toEqual(loc({ line: 2, endLine: 2, unit: "codepoint", kind: "syntax" }));
  });
});

describe("locationToRange: the token, not the line", () => {
  it("runtime: the exact expression Python names (UTF-8 bytes), with a non-ASCII string before it", () => {
    const src = 'def f(x):\n    return x["é"] + 1\n\nd = {"é": "s"}\ny = 1 + f(d)\n';
    expect(cover(src, locationToRange(src, loc({ line: 2, endLine: 2, col: 11, endCol: 22 })))).toBe('x["é"] + 1');
    expect(cover(src, locationToRange(src, loc({ line: 5, endLine: 5, col: 8, endCol: 12 })))).toBe("f(d)");
    expect(cover('s = "ééé" + x_undefined', locationToRange('s = "ééé" + x_undefined', loc({ col: 15, endCol: 26 })))).toBe("x_undefined");
  });
  it("emoji (astral) characters before the token", () => {
    const src = 's = "😀😀" + 1';
    const r = locationToRange(src, loc({ col: 4, endCol: 18 }));
    expect(r).toEqual({ line: 1, col: 5, endLine: 1, endCol: 15 });
    expect(cover(src, r)).toBe('"😀😀" + 1');
  });
  it("a tab-indented line: a tab is one column", () => {
    const src = "def f():\n\treturn undefined_name\n";
    const r = locationToRange(src, loc({ line: 2, endLine: 2, col: 8, endCol: 22 }));
    expect(r).toEqual({ line: 2, col: 9, endLine: 2, endCol: 23 });
    expect(cover(src, r)).toBe("undefined_name");
  });
  it("no column: the line without its indentation and trailing blanks", () => {
    expect(locationToRange("x = 1\n    boom()   \n", loc({ line: 2 }))).toEqual({ line: 2, col: 5, endLine: 2, endCol: 11 });
  });
  it("a multi-line expression keeps its end line", () => {
    const src = "total = add(\n    1,\n    'a')\n";
    expect(locationToRange(src, loc({ line: 1, endLine: 3, col: 8, endCol: 8 }))).toEqual({ line: 1, col: 9, endLine: 3, endCol: 9 });
  });
  it("syntax: unknown end marks the word, the bracket, or the indentation at the offset", () => {
    expect(cover("x = (1,", locationToRange("x = (1,", loc({ col: 4, unit: "codepoint", kind: "syntax" })))).toBe("(");
    const ind = "for i in range(3):\nprint(i)\n";
    expect(cover(ind, locationToRange(ind, loc({ line: 2, endLine: 2, col: 0, endCol: 5, unit: "codepoint", kind: "syntax" })))).toBe("print");
    const tab = "def f():\n\treturn 1\n        x=2\n";
    expect(cover(tab, locationToRange(tab, loc({ line: 3, endLine: 3, col: 0, unit: "codepoint", kind: "syntax" })))).toBe("        ");
    expect(cover("é = 1 ; ü ü", locationToRange("é = 1 ; ü ü", loc({ col: 10, endCol: 11, unit: "codepoint", kind: "syntax" })))).toBe("ü");
    expect(cover("if x\n", locationToRange("if x\n", loc({ col: 4, endCol: 5, unit: "codepoint", kind: "syntax" })))).toBe("x"); // past the end: the last character
  });
  it("a SyntaxError on the line after the last one marks the end of the last non-blank line; other bad lines give null", () => {
    const src = "def f():\n    return (1 +\n";
    expect(locationToRange(src, loc({ line: 4, col: 0, unit: "codepoint", kind: "syntax" }))).toEqual({ line: 2, col: 15, endLine: 2, endCol: 16 });
    expect(locationToRange(src, loc({ line: 9 }))).toBeNull();
    expect(locationToRange(src, loc({ line: 0 }))).toBeNull();
  });
  it("CRLF and lone CR line breaks split lines as Python does", () => {
    const src = "a = 1\r\nb = c\rd = 2";
    expect(cover(src, locationToRange(src, loc({ line: 2, endLine: 2, col: 4, endCol: 5 })))).toBe("c");
    expect(pyLines(src).map((l) => l.text)).toEqual(["a = 1", "b = c", "d = 2"]);
  });
});

describe("offsets for CodeMirror", () => {
  it("rangeToOffsets and offsetsToRange are inverse, across CRLF and astral characters", () => {
    const src = "a = 1\r\nb = '😀' + c\n";
    const r = { line: 2, col: 12, endLine: 2, endCol: 13 };
    const { from, to } = rangeToOffsets(src, r);
    expect(src.slice(from, to)).toBe("c");
    expect(offsetsToRange(src, from, to)).toEqual(r);
  });
  it("locationToDiagnostic gives {from, to, severity, message, source}", () => {
    const src = "x = 1\ny = x + 'a'\n";
    const d = locationToDiagnostic(src, loc({ line: 2, endLine: 2, col: 4, endCol: 11 }), "TypeError: nope");
    expect(d).toEqual({ from: 10, to: 17, severity: "error", message: "TypeError: nope", source: "python-run" });
    expect(src.slice(d!.from, d!.to)).toBe("x + 'a'");
    expect(locationToDiagnostic(src, loc({ line: 2, col: 4, unit: "codepoint", kind: "syntax" }), "m", "warning")?.source).toBe("python-syntax");
    expect(locationToDiagnostic(src, loc({ line: 7 }), "m")).toBeNull();
  });
});

describe("messages and the workspace mark", () => {
  it("pyMarkerMessage keeps the exception line and its friendly hint, not the traceback", () => {
    const text = 'Traceback (most recent call last):\n  File "<exec>", line 2, in f\nZeroDivisionError: division by zero';
    expect(pyMarkerMessage(text)).toBe("ZeroDivisionError: division by zero\nHint: guard the divisor so it is never 0.");
    expect(pyMarkerMessage("json.decoder.JSONDecodeError: Expecting property name")).toBe("json.decoder.JSONDecodeError: Expecting property name");
    expect(pyMarkerMessage("")).toBe("Error");
  });
  it("errorMarkOf: the named file's text converts the range; no location falls back to the whole errorLine of the run file", () => {
    const sources = { "main.py": "import helpers\nhelpers.go()\n", "helpers.py": "def go():\n    return 1 / 0\n" };
    const m = errorMarkOf({ error: "ZeroDivisionError: division by zero", errorLocation: loc({ file: "helpers.py", line: 2, endLine: 2, col: 11, endCol: 16 }) }, { ranFile: "main.py", sources });
    expect(m).toMatchObject({ file: "helpers.py", line: 2, range: { line: 2, col: 12, endLine: 2, endCol: 17, kind: "runtime" } });
    expect(m?.message).toMatch(/^ZeroDivisionError/);
    expect(errorMarkOf({ errorLocation: loc({ line: 2, col: 0, endCol: 7 }) }, { ranFile: "main.py", sources })?.file).toBe("main.py");
    expect(errorMarkOf({ errorLine: 2 }, { ranFile: "main.py", sources })).toEqual({ file: "main.py", line: 2, message: undefined });
    expect(errorMarkOf({ errorLocation: loc({ file: "gone.py", line: 1 }) }, { ranFile: "main.py", sources })).toBeNull();
    expect(errorMarkOf({}, { ranFile: "main.py", sources })).toBeNull();
  });
});

// ---- The worker's Python probe under real CPython (3.11+ needed for positions) ----
const PY = process.env.KLIB_PYTHON ?? "python3";
const version = spawnSync(PY, ["-I", "-c", "import sys; print(sys.version_info[0] * 100 + sys.version_info[1])"], { encoding: "utf8" });
const hasPy = version.status === 0 && Number(version.stdout.trim()) >= 311;

/** Runs `body` after loading the probe; `body` prints one JSON line. */
function py(body: string): unknown {
  const r = spawnSync(PY, ["-I", "-c", `${PY_MARKER_PROBE}\nimport json, sys\n${body}`], { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout.trim().split("\n").pop()!);
}

/** Simulates the worker: run `code` (then `tests`) as "<exec>" in one namespace, store the exception as Pyodide does, read it. */
const simulate = (code: string, tests?: string) => `
import sys, json
ns = {}
phase = "code"
try:
    exec(compile(${JSON.stringify(code)}, "<exec>", "exec"), ns)
    ${tests ? `phase = "tests"\n    _df_mark_own(ns)\n    exec(compile(${JSON.stringify(tests)}, "<exec>", "exec"), ns)` : "pass"}
    print("null")
except BaseException as e:
    sys.last_exc = e
    sys.last_value = e
    print(_df_error_info(type(e).__name__, phase, None) or "null")
`;

describe.skipIf(!hasPy)("the worker's Python probe (CPython)", () => {
  it("_df_syntax: None when it compiles (top-level await allowed); else type, message and 1-based code-point offsets", () => {
    expect(py(`print(json.dumps(_df_syntax("print('hi')\\nawait foo()\\n")))`)).toBeNull();
    expect(py(`print(_df_syntax("if x\\n    pass\\n"))`)).toMatchObject({ type: "SyntaxError", msg: "expected ':'", line: 1, offset: 5 });
    expect(py(`print(_df_syntax("é = 1 ; ü ü\\n"))`)).toMatchObject({ line: 1, offset: 11 });
    expect(py(`print(_df_syntax("return 5\\n"))`)).toMatchObject({ msg: "'return' outside function", offset: 1, endOffset: 9 });
    expect(py(`print(_df_syntax("for i in range(3):\\nprint(i)\\n"))`)).toMatchObject({ type: "IndentationError", line: 2, offset: 1 });
    expect(py(`print(_df_syntax("def f():\\n\\treturn 1\\n        x=2\\n"))`)).toMatchObject({ type: "TabError", line: 3 });
  });
  it("_df_error_info: the frames' byte columns, and the learner frame the mapping picks", () => {
    const info = py(simulate('def f(x):\n    return x["é"] + 1\n\nd = {"é": "s"}\ny = 1 + f(d)\n')) as PyRawErrorInfo;
    const at = pickErrorLocation(info)!;
    expect(at).toMatchObject({ line: 2, col: 11, endCol: 22, unit: "utf8" });
    expect(cover('def f(x):\n    return x["é"] + 1\n', locationToRange('def f(x):\n    return x["é"] + 1\n', at))).toBe('x["é"] + 1');
  });
  it("in the tests phase only the learner's own code objects are marked own (functions, methods, nested lambdas)", () => {
    const code = "class A:\n    def m(self):\n        return (lambda v: v.nope)(self)\n\ndef add(a, b):\n    return a + b\n";
    const a = pickErrorLocation(py(simulate(code, "def helper():\n    return A().m()\nhelper()\n")) as PyRawErrorInfo, { phase: "tests" });
    expect(a).toMatchObject({ file: null, line: 3 });
    const b = pickErrorLocation(py(simulate(code, "assert add(1, 2) == 3\nassert add(1, 'x') == 3\n")) as PyRawErrorInfo, { phase: "tests" });
    expect(b).toMatchObject({ line: 6, col: 11, endCol: 16 });
    // An assert in the tests is not the learner's code: no marker.
    expect(pickErrorLocation(py(simulate(code, "def check():\n    assert add(1, 2) == 4\ncheck()\n")) as PyRawErrorInfo, { phase: "tests" })).toBeNull();
  });
  it("a SyntaxError carries its own fields; a mismatched type name reads nothing", () => {
    expect((py(simulate("x = (1,\ny = 2\n")) as PyRawErrorInfo).syntax).toMatchObject({ filename: "<exec>", line: 1, offset: 5 });
    expect(py(`try:\n    1/0\nexcept Exception as e:\n    sys.last_exc = e\nprint(json.dumps(_df_error_info("TypeError", "code", None)))`)).toBeNull();
  });
});
