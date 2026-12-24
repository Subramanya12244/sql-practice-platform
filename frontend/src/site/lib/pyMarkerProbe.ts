/**
 * Python source the Pyodide worker loads once (into its own private namespace, never the learner's) to read error locations.
 * Kept apart from the worker so the tests can run the very same code under CPython (src/test/sitePyMarkers.test.ts).
 *
 *  - `_df_syntax(src)`: compiles (never runs) `src` with top-level `await` allowed, as Pyodide's runner does. Returns None when it
 *    compiles, else JSON {type, msg, line, offset, endLine, endOffset}. Full `compile` instead of `ast.parse` also reports the
 *    compiler's errors ("'return' outside function", "'break' outside loop"). Warnings are silenced.
 *  - `_df_mark_own(ns)`: after the learner's code ran and before the tests run (both are compiled as "<exec>"), remembers every
 *    "<exec>" code object reachable from the learner's functions and classes, so a test-phase frame can be told apart. Only plain
 *    functions, classes, static/class methods and properties are inspected: no attribute access that could run learner code.
 *    `_df_mark_own()` forgets. (A JavaScript `null` arrives as `JsNull`, not None: pass `undefined`.)
 *  - `_df_error_info(type_name, phase, run_dir)`: reads the exception Pyodide stored in `sys.last_exc` / `sys.last_value` when the
 *    run failed (only when its type name matches the error JavaScript received). Returns JSON `PyRawErrorInfo` (lib/pyMarkers.ts):
 *    SyntaxError fields, and the "<exec>" and run-directory frames (deepest 50) with their positions. Python columns are UTF-8 bytes.
 */
export const PY_MARKER_PROBE = `
import ast as _ast, json as _json, sys as _sys, traceback as _tb, types as _types, warnings as _warnings

_own_ids = None
_own_keep = None

def _df_syntax(src):
    try:
        with _warnings.catch_warnings():
            _warnings.simplefilter("ignore")
            compile(src, "<exec>", "exec", flags=_ast.PyCF_ALLOW_TOP_LEVEL_AWAIT, dont_inherit=True)
        return None
    except SyntaxError as e:
        return _json.dumps({"type": type(e).__name__, "msg": str(e.msg), "line": e.lineno, "offset": e.offset,
                            "endLine": getattr(e, "end_lineno", None), "endOffset": getattr(e, "end_offset", None)})
    except (ValueError, UnicodeError, MemoryError, RecursionError, OverflowError) as e:
        return _json.dumps({"type": type(e).__name__, "msg": str(e), "line": None, "offset": None, "endLine": None, "endOffset": None})

def _df_mark_own(ns=None):
    global _own_ids, _own_keep
    if not isinstance(ns, dict):
        _own_ids = None
        _own_keep = None
        return
    codes, seen_cls, keep, ids = [], set(), [], set()
    def visit(v, depth=0):
        if depth > 4:
            return
        t = type(v)
        if t is staticmethod or t is classmethod:
            visit(v.__func__, depth + 1)
        elif t is property:
            for g in (v.fget, v.fset, v.fdel):
                if g is not None:
                    visit(g, depth + 1)
        elif t is _types.FunctionType:
            codes.append(v.__code__)
            w = v.__dict__.get("__wrapped__")
            if w is not None:
                visit(w, depth + 1)
        elif isinstance(v, type) and id(v) not in seen_cls:
            seen_cls.add(id(v))
            for a in list(type.__dict__["__dict__"].__get__(v).values()):
                visit(a, depth + 1)
    for v in list(ns.values()):
        try:
            visit(v)
        except Exception:
            pass
    while codes:
        c = codes.pop()
        if id(c) in ids or c.co_filename != "<exec>":
            continue
        ids.add(id(c))
        keep.append(c)
        codes.extend(k for k in c.co_consts if isinstance(k, _types.CodeType))
    _own_ids, _own_keep = ids, keep

def _df_error_info(type_name, phase, run_dir=None):
    if not isinstance(run_dir, str):
        run_dir = None
    e = getattr(_sys, "last_exc", None)
    if e is None:
        e = getattr(_sys, "last_value", None)
    if e is None or type(e).__name__ != type_name:
        return None
    out = {"syntax": None, "frames": []}
    if isinstance(e, SyntaxError):
        out["syntax"] = {"filename": e.filename, "line": e.lineno, "offset": e.offset,
                         "endLine": getattr(e, "end_lineno", None), "endOffset": getattr(e, "end_offset", None)}
    prefix = (run_dir or "").rstrip("/") + "/"
    tb = e.__traceback__
    frames = []
    for (fr, _l), fs in zip(_tb.walk_tb(tb), _tb.extract_tb(tb)):
        name = fs.filename
        if name != "<exec>" and not (run_dir and name.startswith(prefix)):
            continue
        own = True
        if name == "<exec>" and phase == "tests":
            own = _own_ids is not None and id(fr.f_code) in _own_ids
        frames.append({"filename": name, "line": fs.lineno, "endLine": getattr(fs, "end_lineno", None),
                       "col": getattr(fs, "colno", None), "endCol": getattr(fs, "end_colno", None), "own": own})
    out["frames"] = frames[-50:]
    return _json.dumps(out)
`;
