"""Execution traces of the Python exercises' reference solutions on the first visible test call (Visual Notes, Agent C).

Usage (from frontend/):  PYTHONHASHSEED=0 python3 scripts/vnotes_py_traces.py src/site/content/python > out.json
Run by src/test/vnotesProblemsPython.test.ts (which compares with py-traces.json, or writes it with VNOTES_WRITE=1).

For each exercise outside the pandas-/numpy- set: load the solution, run the visible-test lines before the first `assert` as
setup, then evaluate the first assert's call (left side of a comparison) under sys.settrace and record, for each line of the
solution that ran, the variables of that frame right after it. Exercises are skipped (not traced) when the call is not a
plain call of a solution function, when it fails or takes too long, or when the recorded values are not reproducible
(memory addresses, temporary paths, clocks). Every value comes from actually running the code.
"""
import ast
import json
import os
import re
import signal
import sys
import tempfile
import types
from pathlib import Path

MAX_EVENTS = 400
MAX_STEPS = 14
MAX_VARS = 6
CLIP = 48
UNSTABLE = re.compile(r" at 0x[0-9a-f]+|/tmp|/var/folders|/private/|tmp[a-z0-9_]{6,}|\d{10}\.\d+", re.I)


class Stop(Exception):
    pass


class Skip(Exception):
    pass


def task_of(md: str) -> dict | None:
    m = re.search(r"```task\n(\{[\s\S]*?\})\s*\n```", md)
    return json.loads(m.group(1)) if m else None


def show(v) -> str:
    r = "{" + ", ".join(sorted(map(repr, v))) + "}" if isinstance(v, (set, frozenset)) and v else repr(v)
    return r if len(r) <= CLIP else r[: CLIP - 1] + "…"


def snapshot(frame) -> dict:
    out = {}
    for k, v in frame.f_locals.items():
        if k.startswith("__") or isinstance(v, (types.ModuleType, types.FunctionType, type, types.BuiltinFunctionType)):
            continue
        out[k] = show(v)
        if len(out) >= MAX_VARS:
            break
    return out


def first_call(tests: str, defined: set[str]):
    tree = ast.parse(tests)
    setup = []
    calls = lambda e: isinstance(e, ast.Call) and isinstance(e.func, ast.Name) and e.func.id in defined  # noqa: E731
    for node in tree.body:
        # `r = f(...)` before the first assert: trace that call (it is what the asserts then check).
        if isinstance(node, ast.Assign) and calls(node.value):
            return setup, ast.unparse(node.value)
        if isinstance(node, ast.Assert):
            expr = node.test
            if isinstance(expr, ast.Compare):
                expr = expr.left
            if isinstance(expr, ast.Call):
                fn = expr.func
                name = fn.id if isinstance(fn, ast.Name) else None
                if name in defined:
                    return setup, ast.unparse(expr)
            return None
        setup.append(node)
    return None


def trace_one(solution: str, tests: str):
    ns: dict = {"__name__": "__exercise__"}
    exec(compile(solution, "<solution>", "exec"), ns)
    defined = {k for k, v in ns.items() if isinstance(v, (types.FunctionType, type))}
    found = first_call(tests, defined)
    if not found:
        raise Skip("first visible test is not a plain call of a solution function")
    setup, call = found
    exec(compile(ast.Module(body=setup, type_ignores=[]), "<tests>", "exec"), ns)
    steps, pending, events = [], {}, [0]

    def local(frame, event, arg):
        events[0] += 1
        if events[0] > MAX_EVENTS:
            raise Stop()
        key = id(frame)
        if event == "line":
            if key in pending:
                steps.append({"line": pending[key], "vars": snapshot(frame)})
            pending[key] = frame.f_lineno
        elif event == "return" and key in pending:
            steps.append({"line": pending.pop(key), "vars": snapshot(frame), "note": f"returns {show(arg)}"})
        return local

    def glob(frame, event, arg):
        return local if frame.f_code.co_filename == "<solution>" else None

    signal.alarm(3)
    sys.settrace(glob)
    try:
        result = eval(compile(call, "<call>", "eval"), ns)
    finally:
        sys.settrace(None)
        signal.alarm(0)
    if not steps:
        raise Skip("no solution line ran")
    text = json.dumps(steps) + repr(result)
    if UNSTABLE.search(text):
        raise Skip("values not reproducible (addresses, paths or clocks)")
    return {"call": call, "result": show(result), "steps": steps[:MAX_STEPS], "totalSteps": len(steps)}


def main() -> None:
    md_dir = Path(sys.argv[1]).resolve()
    signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(Stop()))
    out, skipped = {}, {}
    for path in sorted(md_dir.glob("*.md")):
        slug = path.stem
        if slug.startswith(("pandas-", "numpy-")):
            continue
        task = task_of(path.read_text(encoding="utf-8"))
        if not task or task.get("type") != "python":
            continue
        cwd = os.getcwd()
        with tempfile.TemporaryDirectory() as tmp:
            os.chdir(tmp)
            try:
                t = trace_one(task["solution"], task["tests"])
            except Skip as e:
                t, skipped[slug] = None, str(e)
            except (Exception, Stop) as e:  # noqa: BLE001 - any failure means "no trace"
                t, skipped[slug] = None, f"call failed or too long ({type(e).__name__})"
            finally:
                os.chdir(cwd)
        if t:
            out[slug] = t
    print(json.dumps({"python": sys.version.split()[0], "traces": out, "skipped": skipped}, indent=1, ensure_ascii=False, sort_keys=True))


if __name__ == "__main__":
    main()
