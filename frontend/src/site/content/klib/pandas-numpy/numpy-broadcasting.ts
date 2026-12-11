import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): visual entry note. Long-form theory: Daily d065 (vectorisation and broadcasting), d063, d064, d066. */
export default defineConceptNote({
  version: 1,
  id: "numpy-broadcasting",
  subject: "pandas-numpy",
  category: "NumPy",
  title: "NumPy broadcasting: the shape rules with worked shapes",
  difficulty: "Intermediate",
  summary: "Broadcasting lets NumPy combine arrays of different shapes element-wise by aligning shapes from the right and stretching dimensions of size 1, without copying data.",
  keywords: ["broadcasting", "shape", "ndim", "np.newaxis", "reshape", "vectorisation", "element-wise", "axis", "broadcast_shapes", "numpy"],
  tags: ["numpy", "broadcasting", "vectorisation", "arrays"],
  estMinutes: 12,
  topics: ["numpy-broadcasting", "numpy-mathematical-operations", "pandas-vectorization"],
  prerequisites: ["day:d063", "day:d064"],
  related: ["klib:pandas-groupby", "day:d066", "note:python-numpy", "vn:subject:numpy"],
  status: "published",
  covers: {
    tags: ["broadcasting", "NumPy vectorisation", "vectorisation"],
    learningTopics: ["python-numpy"],
    notes: ["python-numpy"],
  },

  learn: [
    "The two broadcasting rules: align shapes from the right, and each pair of sizes must be equal or contain a 1.",
    "How to predict the result shape of an operation before running it.",
    "How to add an axis with `np.newaxis` / `reshape` so a 1-D array broadcasts along the axis you mean.",
    "Common uses: centring columns, scaling rows, building grids and pairwise differences.",
  ],
  definition:
    "**Broadcasting** is the set of rules NumPy uses to apply an element-wise operation to arrays of different shapes. Shapes are compared from the trailing (rightmost) dimension; missing leading dimensions count as 1. Two sizes are compatible when they are **equal** or **one of them is 1**, and a size-1 dimension is treated as if its values were repeated along that dimension. Incompatible shapes raise `ValueError`.",
  why:
    "Data work is full of *apply this vector to every row* operations: subtract each column's mean, divide each row by its total, add a bias per channel. Without broadcasting you would write loops or build tiled copies with `np.tile`. Broadcasting expresses them in one vectorised expression that runs in compiled code and does not materialise the repeated copies.",
  analogy:
    "A stamp and a sheet of paper: a row-shaped stamp (shape `(4,)`) is pressed on every row of a `(3, 4)` sheet. The stamp is not copied three times; it is reused.",
  howItWorks: [
    {
      heading: "The rules",
      blocks: [
        { type: "steps", items: [
          { title: "Align from the right", md: "Write the shapes right-aligned. If one array has fewer dimensions, pad its shape with 1s on the left: `(4,)` against `(3, 1)` becomes `(1, 4)`." },
          { title: "Compare each dimension", md: "Sizes must be equal, or one of them must be 1. Otherwise: `ValueError: operands could not be broadcast together`." },
          { title: "Result shape", md: "Each result dimension is the larger of the pair. A size-1 dimension is stretched (virtually repeated).", tone: "result" },
        ] },
      ],
    },
    {
      heading: "Worked shapes",
      blocks: [
        {
          type: "table",
          columns: ["a.shape", "b.shape", "aligned", "result"],
          rows: [
            ["(3, 4)", "(4,)", "(3, 4) vs (1, 4)", "(3, 4)"],
            ["(3, 1)", "(4,)", "(3, 1) vs (1, 4)", "(3, 4)"],
            ["(2, 3, 4)", "(3, 1)", "(2, 3, 4) vs (1, 3, 1)", "(2, 3, 4)"],
            ["(8, 1, 6)", "(7, 1)", "(8, 1, 6) vs (1, 7, 1)", "(8, 7, 6)"],
            ["(5, 4)", "(1,)", "(5, 4) vs (1, 1)", "(5, 4)"],
            ["(3, 2)", "(3,)", "(3, 2) vs (1, 3)", "error: 2 vs 3"],
          ],
          highlightRows: [5],
          caption: "The last row fails: trailing sizes 2 and 3 are different and neither is 1.",
        },
      ],
    },
    {
      heading: "Choosing the axis with np.newaxis",
      blocks: [
        { type: "prose", md: "A 1-D array of length *n* always aligns with the **last** axis. To apply per-row values (one per row of a `(3, 2)` matrix), turn the `(3,)` vector into a column `(3, 1)` with `v[:, np.newaxis]`, `v.reshape(-1, 1)`, or keep the axis when you compute it with `keepdims=True` (`m.mean(axis=1, keepdims=True)`)." },
        { type: "callout", tone: "warning", title: "Accidental outer products", md: "`(3, 1) + (3,)` is valid and gives a `(3, 3)` matrix, not three sums. When a result shape surprises you, print the shapes of the operands first." },
      ],
    },
  ],
  visual: [
    {
      type: "transform",
      inputs: [
        { type: "array", name: "col (3, 1)", values: [[0], [10], [20]], dtype: "int64" },
        { type: "array", name: "row (4,)", values: [1, 2, 3, 4], dtype: "int64" },
      ],
      op: "col + row",
      opLang: "python",
      output: { type: "array", name: "grid (3, 4)", values: [[1, 2, 3, 4], [11, 12, 13, 14], [21, 22, 23, 24]], dtype: "int64", highlight: { axis: 0, tone: "result" } },
      caption: "`(3, 1)` stretches across 4 columns and `(4,)` stretches down 3 rows: every pair is added, giving `(3, 4)`.",
    },
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Checking whether two shapes broadcast",
        desc: "Pad the shorter shape with ones on the left. Then, for each dimension from the right, check whether the sizes are equal or one is 1. If any pair fails, NumPy raises ValueError. If all pass, the result size of each dimension is the larger of the pair.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "pad", label: "Pad shorter shape with 1s on the left" },
          { id: "cmp", label: "Next dimension from the right", shape: "pill" },
          { id: "ok", label: "Equal, or one is 1?", shape: "diamond" },
          { id: "err", label: "ValueError: cannot broadcast", tone: "warning" },
          { id: "take", label: "Result size = max of the pair", tone: "definition" },
          { id: "done", label: "All dimensions done → result shape", tone: "result" },
        ],
        edges: [
          { from: "pad", to: "cmp" },
          { from: "cmp", to: "ok" },
          { from: "ok", to: "err", label: "no" },
          { from: "ok", to: "take", label: "yes" },
          { from: "take", to: "cmp", label: "more dims", style: "dashed" },
          { from: "take", to: "done", label: "none left" },
        ],
      },
    },
  ],
  syntax: {
    lang: "python",
    template: "{a} {op} {b}{newaxis}",
    parts: [
      { key: "a", label: "array a", md: "Any array, for example a `(rows, cols)` matrix." },
      { key: "op", label: "element-wise operator", md: "`+ - * / ** < ==` or any ufunc such as `np.maximum`." },
      { key: "b", label: "array b", md: "A smaller array whose shape is compatible after right-alignment." },
      { key: "newaxis", label: "[:, np.newaxis]", md: "Optional: adds a size-1 axis so a 1-D array lines up with rows instead of columns.", optional: true, tone: "advanced" },
    ],
  },
  examples: [
    {
      title: "Grid, column centring, and fixing a row-wise operation with np.newaxis",
      lang: "python",
      code: `import numpy as np

col = np.array([[0], [10], [20]])   # shape (3, 1)
row = np.array([1, 2, 3, 4])        # shape (4,)
grid = col + row
print(col.shape, "+", row.shape, "->", grid.shape)
print(grid)

scores = np.array([[50.0, 80.0], [70.0, 60.0], [90.0, 100.0]])  # (3, 2)
col_means = scores.mean(axis=0)                                  # (2,)
print(col_means.shape, col_means)
print(scores - col_means)

row_means = scores.mean(axis=1)                                  # (3,)
try:
    scores - row_means
except ValueError as err:
    print("ValueError:", str(err).strip())
print(scores - row_means[:, np.newaxis])`,
      run: "cpython",
      output: {
        kind: "text",
        text: `(3, 1) + (4,) -> (3, 4)
[[ 1  2  3  4]
 [11 12 13 14]
 [21 22 23 24]]
(2,) [70. 80.]
[[-20.   0.]
 [  0. -20.]
 [ 20.  20.]]
ValueError: operands could not be broadcast together with shapes (3,2) (3,)
[[-15.  15.]
 [  5.  -5.]
 [ -5.   5.]]`,
      },
      walkthrough: [
        { lines: [3, 7], md: "`(3, 1)` and `(4,)` align as `(3, 1)` vs `(1, 4)`; both size-1 dimensions stretch, so the result is a `(3, 4)` grid of all sums." },
        { lines: [9, 12], md: "Column means have shape `(2,)`, which aligns with the last axis of `(3, 2)`: each column is centred on its own mean (70 and 80)." },
        { lines: [14, 18], md: "Row means have shape `(3,)`, but the last axis of `scores` has size 2: 2 vs 3, neither is 1, so NumPy raises `ValueError`." },
        { lines: [19, 19], md: "`row_means[:, np.newaxis]` has shape `(3, 1)`, so it stretches across the columns: each row is centred on its own mean (65, 65, 95)." },
      ],
    },
    {
      title: "Predict the result shape by hand, then let NumPy confirm",
      lang: "python",
      code: `import numpy as np

def broadcast_shape(a, b):
    n = max(len(a), len(b))
    a = (1,) * (n - len(a)) + a   # pad the shorter shape with 1s on the left
    b = (1,) * (n - len(b)) + b
    out = []
    for x, y in zip(a, b):        # compare dimension by dimension
        if x != y and x != 1 and y != 1:
            return None           # incompatible
        out.append(max(x, y))     # a size-1 dimension stretches
    return tuple(out)

pairs = [((3, 1), (4,)), ((2, 3, 4), (3, 1)), ((5, 4), (1,)), ((3, 2), (3,)), ((8, 1, 6), (7, 1))]
for a, b in pairs:
    mine = broadcast_shape(a, b)
    try:
        real = np.broadcast_shapes(a, b)
    except ValueError:
        real = None
    print(a, "with", b, "->", mine, "| numpy agrees:", mine == real)`,
      run: "cpython",
      output: {
        kind: "text",
        text: `(3, 1) with (4,) -> (3, 4) | numpy agrees: True
(2, 3, 4) with (3, 1) -> (2, 3, 4) | numpy agrees: True
(5, 4) with (1,) -> (5, 4) | numpy agrees: True
(3, 2) with (3,) -> None | numpy agrees: True
(8, 1, 6) with (7, 1) -> (8, 7, 6) | numpy agrees: True`,
      },
      walkthrough: [
        { lines: [3, 6], md: "Rule 1: pad the shorter shape with 1s on the left so both have the same number of dimensions." },
        { lines: [7, 12], md: "Rule 2: each pair must be equal or contain a 1; the result takes the larger size. Any other pair makes the shapes incompatible." },
        { lines: [14, 21], md: "`np.broadcast_shapes` (NumPy 1.20+) computes the result shape without creating arrays; the hand-written rule agrees on all five cases, including the failing `(3, 2)` with `(3,)`." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Subtracting per-row values without a new axis",
      wrong: { lang: "python", code: "m - m.mean(axis=1)        # (3, 2) - (3,) -> ValueError" },
      right: { lang: "python", code: "m - m.mean(axis=1, keepdims=True)   # (3, 2) - (3, 1)" },
      why: "A 1-D array aligns with the last axis. Keeping the reduced axis (or adding one with `np.newaxis`) lines it up with the rows.",
    },
    {
      title: "An accidental outer operation",
      wrong: { lang: "python", code: "a = np.array([[1], [2], [3]])   # (3, 1)\nb = np.array([10, 20, 30])      # (3,)\na + b                           # (3, 3), not 3 sums" },
      right: { lang: "python", code: "a.ravel() + b                   # (3,) + (3,) -> (3,)" },
      why: "`(3, 1)` and `(3,)` are compatible, so NumPy silently builds a 3 × 3 result. Check shapes when a result is larger than expected.",
    },
    {
      title: "Building tiled copies by hand",
      wrong: { lang: "python", code: "m - np.tile(col_means, (m.shape[0], 1))" },
      right: { lang: "python", code: "m - col_means" },
      why: "Broadcasting already repeats the vector virtually; `np.tile` allocates a full copy for nothing.",
    },
  ],
  whenToUse: [
    "Applying one value per column or per row to a matrix (centring, scaling, normalising).",
    "Building grids and pairwise tables, for example all pairwise differences `x[:, None] - x[None, :]`.",
    "Replacing Python loops over rows with one vectorised expression.",
  ],
  whenNotToUse: [
    "Pairwise operations on very large arrays: the full result is materialised and may not fit in memory; process in chunks.",
    "When the shapes only match by accident: reshape explicitly so the intent is visible.",
  ],
  interview: [
    { q: "State NumPy's broadcasting rules.", a: "Compare shapes from the rightmost dimension, padding the shorter shape with 1s on the left. Each pair must be equal or contain a 1; the result takes the larger size in each dimension. Otherwise a ValueError is raised.", level: "Beginner" },
    { q: "What is the shape of (8, 1, 6) + (7, 1)?", a: "Align as (8, 1, 6) vs (1, 7, 1): 8 vs 1 → 8, 1 vs 7 → 7, 6 vs 1 → 6, so (8, 7, 6).", level: "Intermediate" },
    { q: "How do you subtract each row's mean from a 2-D array?", a: "`m - m.mean(axis=1, keepdims=True)` or `m - m.mean(axis=1)[:, np.newaxis]`, so the means have shape (rows, 1) and stretch across the columns.", level: "Intermediate" },
    { q: "Does broadcasting copy data?", a: "No. The size-1 dimension is read repeatedly (internally with a stride of 0); only the result array is allocated.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:d065", label: "Daily d065: vectorisation and broadcasting", href: "/daily/day/65" },
    { entryId: "day:d063", label: "Daily d063: ndarray basics (shape and ndim)", href: "/daily/day/63" },
    { entryId: "day:d066", label: "Daily d066: aggregation and axes", href: "/daily/day/66" },
    { entryId: "note:python-numpy", label: "Theory note: NumPy overview", href: "/notes/python-numpy" },
    { entryId: "vn:subject:numpy", label: "Visual Notes: NumPy subject map", href: "/visual-notes/subject/numpy" },
    { entryId: "tool:data", label: "Pandas and NumPy Visual Studio", href: "/visual/data" },
  ],
  practice: [
    { kind: "python-exercise", ref: "numpy-vectorised-zscore", href: "/practice/python/numpy-vectorised-zscore", label: "Vectorised outlier detection with NumPy" },
    { kind: "python-exercise", ref: "numpy-minmax-scale", href: "/practice/python/numpy-minmax-scale", label: "Min-max scaling with NumPy" },
    { kind: "daily", ref: "d065", href: "/daily/day/65", label: "Day 65: Vectorisation and broadcasting" },
    { kind: "daily", ref: "d067", href: "/daily/day/67", label: "Day 67: NumPy mini-project: sensor readings" },
    { kind: "visual-tool", ref: "data", href: "/visual/data", label: "Pandas and NumPy Visual Studio" },
  ],
  revision: [
    "Align shapes from the right; pad the shorter one with 1s on the left.",
    "Each pair: equal or one is 1 → result takes the larger; otherwise ValueError.",
    "A 1-D array lines up with the last axis; use `[:, np.newaxis]` or `keepdims=True` for per-row values.",
    "No copies are made; only the result is allocated.",
    "Unexpectedly big result? Check for an accidental `(n, 1)` vs `(n,)` outer operation.",
  ],
  keyTerms: [
    { term: "Shape", md: "Tuple of an array's sizes per dimension, e.g. `(3, 4)`." },
    { term: "np.newaxis", md: "Alias for `None` in indexing; inserts a dimension of size 1." },
  ],
  references: ["NumPy user guide: Broadcasting", "NumPy API reference: numpy.broadcast_shapes"],
});
