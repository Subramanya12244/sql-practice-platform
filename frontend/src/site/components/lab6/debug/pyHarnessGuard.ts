/**
 * Lab-scoped hardening of the Python debugging check (PHASE6_REVIEW.md, minor item: learner Python can neutralise the test harness).
 *
 * lib/tasks.ts runPythonTask hands the worker `run(code, tests)`, where `tests` is the counting harness. The worker runs both in ONE
 * module namespace, the learner's code first. A module-level name in the learner's code that shadows a builtin the harness calls
 * therefore reaches the harness:
 *  - `exec = lambda *a, **k: None` turns every test into a pass (the harness counts a statement as passed when exec returns);
 *  - an innocent helper called `compile` or `print` breaks the check of correct code.
 * guardTests wraps the harness so that it runs in a COPY of that namespace in which every public builtin name is the real builtin
 * again and `__builtins__` is the real builtins module. The learner's functions keep their own globals, so their behaviour does not
 * change; only the harness and the test statements see the real builtins. lib/tasks.ts is not changed, so no other exercise is affected.
 *
 * Not covered, by design (a learning aid, not an exam; see docs/roadmap/PHASE6_DEBUG_PY_NOTES.md "Review fixes"): patching the
 * builtins module itself or a stdlib module the harness imports (ast, json), returning objects whose __eq__ is always True, and
 * anything else that code running in the same interpreter can do.
 */
export function guardTests(tests: string): string {
  return `import builtins as _df_bi
_df_ns = _df_bi.dict(_df_bi.globals())
for _df_k in _df_bi.dir(_df_bi):
    if not _df_k.startswith("_"):
        _df_ns.pop(_df_k, None)
_df_ns["__builtins__"] = _df_bi
_df_bi.exec(_df_bi.compile(${JSON.stringify(tests)}, "<tests>", "exec"), _df_ns)
`;
}
