"""Run the reference solution of each Pandas/NumPy exercise on the inputs of pydata-visuals.ts and print the outputs as JSON.

Usage (from frontend/):  <python with pandas+numpy> scripts/vnotes_pydata_verify.py src/site/content/python < spec.json
The spec JSON ({slug: {inputs, visuals}}) is written by src/test/vnotesProblemsPydata.test.ts, which also runs this script.
Nothing here is authored output: every value printed comes from executing the exercise's own `solution`.
"""
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd


def solution_of(md_dir: Path, slug: str) -> str:
    text = (md_dir / f"{slug}.md").read_text(encoding="utf-8")
    m = re.search(r"```task\n(\{[\s\S]*?\})\s*\n```", text)
    return json.loads(m.group(1))["solution"]


def cell(v):
    if v is None:
        return None
    if v is pd.NaT:
        return "NaT"
    if v is pd.NA:
        return "<NA>"
    if isinstance(v, pd.Timestamp):
        return v.strftime("%Y-%m-%d") if v == v.normalize() else v.isoformat(sep=" ")
    if isinstance(v, (np.bool_, bool)):
        return bool(v)
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (float, np.floating)):
        # As pandas prints it (10.0, not 10): JSON numbers would lose the ".0".
        return "NaN" if math.isnan(v) else repr(float(v))
    return v if isinstance(v, (int, str)) else str(v)


def frame(df: pd.DataFrame) -> dict:
    return {
        "kind": "dataframe",
        "columns": [str(c) for c in df.columns],
        "index": [cell(i) for i in df.index],
        "index_name": None if df.index.name is None else str(df.index.name),
        "rows": [[cell(v) for v in row] for row in df.astype(object).itertuples(index=False, name=None)],
        "dtypes": [str(t) for t in df.dtypes],
    }


def value(v) -> dict:
    if isinstance(v, pd.DataFrame):
        return frame(v)
    if isinstance(v, pd.Series):
        return frame(v.to_frame())
    if isinstance(v, np.ndarray):
        return {"kind": "array", "values": v.tolist(), "dtype": str(v.dtype), "shape": list(v.shape)}
    return {"kind": "value", "repr": repr(v)}


def build_input(spec: dict):
    if spec["kind"] == "dataframe":
        cols = spec["columns"]
        out = pd.DataFrame({c: [r[i] for r in spec["rows"]] for i, c in enumerate(cols)})
        return out.astype(spec["dtypes"]) if spec.get("dtypes") else out
    return list(spec["values"])


def main() -> None:
    md_dir = Path(sys.argv[1])
    specs = json.load(sys.stdin)
    out = {}
    for slug, spec in sorted(specs.items()):
        ns: dict = {}
        exec(compile(solution_of(md_dir, slug), f"<{slug}>", "exec"), ns)
        inputs = {i["name"]: build_input(i) for i in spec["inputs"]}
        shown = {name: value(np.asarray(v)) if isinstance(v, list) else value(v) for name, v in inputs.items()}
        results = []
        for vis in spec["visuals"]:
            env = dict(ns)
            env.update({k: (v.copy() if isinstance(v, pd.DataFrame) else list(v)) for k, v in inputs.items()})
            results.append({"call": vis["call"], "output": value(eval(vis["call"], env))})
        out[slug] = {"inputs": shown, "results": results}
    print(json.dumps({
        "python": sys.version.split()[0],
        "pandas": pd.__version__,
        "numpy": np.__version__,
        "exercises": out,
    }, indent=1, ensure_ascii=False, sort_keys=True))


if __name__ == "__main__":
    main()
