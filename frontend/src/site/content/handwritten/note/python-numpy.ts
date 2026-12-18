import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-numpy.md (/notes/python-numpy). Converter D2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-numpy",
  sourceHash: "b83ff649880e",
  title: "NumPy: one dtype, one block of memory, whole-array maths",
  summary: "NumPy's ndarray stores one dtype in contiguous memory, so ufuncs, masks, np.where/np.select and broadcasting replace Python loops; slices are views, masks are copies, and NaN exists only for floats.",
  author: "D2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H3r", notes: ["Content: sourceHash matches; source read side by side; source code blocks 0, 1, 2, 4 verbatim, Mermaid (index 3) redrawn with the same 4 nodes and 4 edges; 5 cpython examples run with .venv-daily and match (the broadcast ValueError line differs only by NumPy's trailing space); broadcasting transform (3,1)+(4,) -> (3,4) values, the revenue transform, the nanmean fill table, the view/copy compare arrays and the int8 wrap (-56, -36) all checked numerically; walkthrough and annotation line refs checked; all 3 exercises and 4 interview answers taught; Quick revision carried as takeaways 6/6. Nit only: the NaN-stats walkthrough says 'column 2' (1-based) while the table beside it labels that column c1.", "Visual (H3r): preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "ndarray", md: "A **fixed-type, N-dimensional array** with fast element-wise operations written in C. Every pandas column is backed by one." },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "A list of a million floats vs one NumPy array",
            desc: "A Python list holds references, and each reference points to a separate float object with its own header. A NumPy array is one block of memory holding raw float64 values side by side, described by a dtype and a shape, so one compiled loop can process all of them.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "list", label: "Python list", tone: "warning", style: "dashed" },
              { id: "arr", label: "NumPy ndarray", tone: "result" },
            ],
            nodes: [
              { id: "lst", label: "list", sub: "array of references", group: "list" },
              { id: "o1", label: "float object 18.0", group: "list", shape: "note" },
              { id: "o2", label: "float object 19.0", group: "list", shape: "note" },
              { id: "o3", label: "... a million objects", group: "list", shape: "note" },
              { id: "hdr", label: "dtype float64 · shape (1000000,)", group: "arr", tone: "definition" },
              { id: "buf", label: "| 18.0 | 19.0 | 10.0 | ... |", sub: "one contiguous block", group: "arr", shape: "db" },
            ],
            edges: [
              { from: "lst", to: "o1", style: "dashed" },
              { from: "lst", to: "o2", style: "dashed" },
              { from: "lst", to: "o3", style: "dashed" },
              { from: "hdr", to: "buf", label: "describes" },
            ],
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Vectorised maths is often **10-100x faster** than Python loops (the source's estimate).",
            "Masks, `where` and `select` replace row-by-row `if` logic.",
            "Dtypes explain pandas **memory use and NaN behaviour**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: dtype, shape, ufuncs, broadcasting",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "dtype + shape", md: "Every array has one: `int64`, `float64`, `bool`, `datetime64`... and a tuple of dimension sizes." },
            { term: "ufunc", md: "An operation applied to **all elements at once** in compiled code." },
            { term: "broadcasting", md: "Stretches smaller arrays to match shapes **without copying**.", tone: "advanced" },
            { term: "view vs copy", md: "Slices are **views** on the same memory; boolean indexing returns **copies**.", tone: "warning" },
            { term: "NaN", md: "Exists only for **floats**: an int column with a missing value becomes float." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "array", name: "col (3, 1)", values: [[0], [10], [20]], dtype: "int64" },
            { type: "array", name: "row (4,)", values: [1, 2, 3, 4], dtype: "int64" },
          ],
          op: "col + row",
          opLang: "python",
          output: { type: "array", name: "grid (3, 4)", values: [[1, 2, 3, 4], [11, 12, 13, 14], [21, 22, 23, 24]], dtype: "int64", highlight: { axis: 1, tone: "advanced" } },
          caption: "Trailing dimensions align: 1 vs 4 → 4; the missing leading dim of `row` → 3. Result `(3, 4)`, as executed below.",
        },
        {
          type: "example",
          example: {
            title: "Broadcasting rules in action",
            lang: "python",
            code: "import numpy as np\n\ncol = np.array([[0], [10], [20]])     # shape (3, 1)\nrow = np.array([1, 2, 3, 4])          # shape (4,)\ngrid = col + row                      # both stretched to (3, 4)\nprint(grid.shape)\nprint(grid)\nprint((np.ones((3, 1)) + np.ones(4)).shape)\ntry:\n    np.ones((3, 2)) + np.ones(4)      # trailing dims 2 vs 4: no rule applies\nexcept ValueError as e:\n    print(\"ValueError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "(3, 4)\n[[ 1  2  3  4]\n [11 12 13 14]\n [21 22 23 24]]\n(3, 4)\nValueError: operands could not be broadcast together with shapes (3,2) (4,)" },
            walkthrough: [
              { lines: [3, 7], md: "A column of 3 plus a row of 4: every pair added, shape `(3, 4)`." },
              { lines: [8, 8], md: "Exercise 3: `np.ones((3, 1)) + np.ones(4)` has shape `(3, 4)`." },
              { lines: [9, 12], md: "Trailing sizes 2 and 4 differ and neither is 1: `ValueError`." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: create, compute, mask, branch",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import numpy as np\n\na = np.array([1, 2, 3], dtype=np.int64)\nnp.zeros((3, 4)); np.arange(0, 10, 2); np.linspace(0, 1, 5)\na * 2; a + b; np.sqrt(a); a.sum(); a.mean(axis=0)\na[a > 1]                       # boolean mask\nnp.where(cond, x, y)           # vectorised if/else\nnp.nanmean(a)                  # ignore NaN",
          annotations: [
            { line: 3, note: "Explicit dtype." },
            { line: 4, note: "Constructors: zeros of a shape, a stepped range, evenly spaced points." },
            { line: 5, note: "Element-wise ufuncs and reductions; `axis=0` reduces down the rows." },
            { line: 6, note: "Boolean mask: keep elements where the condition is True." },
            { line: 7, note: "Vectorised if/else." },
            { line: 8, note: "Statistics that skip NaN." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: vectorised arithmetic, masks, NaN-aware broadcasting",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Vectorised arithmetic and masks",
            lang: "python",
            code: "import numpy as np\n\nprice = np.array([18.0, 19.0, 10.0, 22.0])\nqty = np.array([12, 10, 5, 0])\ndiscount = np.array([0.0, 0.1, 0.0, 0.05])\n\nrevenue = price * qty * (1 - discount)\nprint(revenue, revenue.sum())\nprint(\"big lines:\", revenue[revenue > 100])\nprint(np.where(qty == 0, \"empty\", \"ok\"))",
            run: "cpython",
            output: { kind: "text", text: "[216. 171.  50.   0.] 437.0\nbig lines: [216. 171.]\n['ok' 'ok' 'ok' 'empty']" },
            walkthrough: [
              { lines: [7, 8], md: "One expression computes all four line revenues; `.sum()` reduces them." },
              { lines: [9, 9], md: "The mask `revenue > 100` keeps two lines." },
              { lines: [10, 10], md: "`np.where` labels each line without an `if`." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "array", name: "price", values: [18.0, 19.0, 10.0, 22.0], dtype: "float64" },
            { type: "array", name: "qty", values: [12, 10, 5, 0], dtype: "int64" },
            { type: "array", name: "discount", values: [0.0, 0.1, 0.0, 0.05], dtype: "float64" },
          ],
          op: "price * qty * (1 - discount)",
          opLang: "python",
          output: { type: "array", name: "revenue", values: [216.0, 171.0, 50.0, 0.0], dtype: "float64", highlight: { cells: [[0], [1]], tone: "result" } },
          caption: "Position by position, no loop. Highlighted: the `revenue > 100` mask (`[216. 171.]`).",
        },
        {
          type: "example",
          example: {
            title: "Broadcasting and NaN-aware stats",
            lang: "python",
            code: "import numpy as np\n\nm = np.array([[1.0, 2.0, 3.0], [4.0, np.nan, 6.0]])\ncol_means = np.nanmean(m, axis=0)\nprint(\"column means:\", col_means)\nfilled = np.where(np.isnan(m), col_means, m)   # broadcast row of means\nprint(filled)\nprint((m - np.nanmean(m)).round(2))",
            run: "cpython",
            output: { kind: "text", text: "column means: [2.5 2.  4.5]\n[[1. 2. 3.]\n [4. 2. 6.]]\n[[-2.2 -1.2 -0.2]\n [ 0.8  nan  2.8]]" },
            walkthrough: [
              { lines: [4, 5], md: "`nanmean` per column (`axis=0`) skips the NaN: column 2's mean is just `2.0`." },
              { lines: [6, 7], md: "`col_means` (shape `(3,)`) broadcasts across both rows; NaN cells take their column's mean." },
              { lines: [8, 8], md: "Subtract the overall NaN-mean (3.2): plain arithmetic keeps the NaN." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["m", "c0", "c1", "c2"], rows: [["row 0", 1.0, 2.0, 3.0], ["row 1", 4.0, "nan", 6.0]], highlightCols: [2] },
            { type: "table", columns: ["col_means", "c0", "c1", "c2"], rows: [["(3,)", 2.5, 2.0, 4.5]] },
          ],
          op: "np.where(np.isnan(m), col_means, m)",
          opLang: "python",
          output: { type: "table", columns: ["filled", "c0", "c1", "c2"], rows: [["row 0", 1.0, 2.0, 3.0], ["row 1", 4.0, 2.0, 6.0]], highlightRows: [1], tone: "result" },
          caption: "The row of means is broadcast to `(2, 3)`; only the NaN cell is replaced.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: pandas on top of NumPy",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Each DataFrame column is an ndarray; maths runs in C",
            desc: "A pandas DataFrame holds its columns as NumPy arrays: an int64 column and a float64 column. Arithmetic on those columns is executed by NumPy ufuncs in compiled C code.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "df", label: "pandas DataFrame", tone: "definition", shape: "doc" },
              { id: "col1", label: "column", sub: "int64 ndarray" },
              { id: "col2", label: "column", sub: "float64 ndarray" },
              { id: "ufunc", label: "NumPy ufuncs in C", tone: "result", shape: "service" },
            ],
            edges: [
              { from: "df", to: "col1" },
              { from: "df", to: "col2" },
              { from: "col1", to: "ufunc" },
              { from: "col2", to: "ufunc" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: buckets and z-score outliers, no loops",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "1,000 amounts → outlier positions and bucket counts",
            desc: "Generate 1,000 normal amounts with a seeded generator and plant two outliers. One branch computes z-scores and keeps positions where the absolute z-score is above 4. The other branch labels each amount low, mid or high with np.select and counts each label with np.unique.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "amt", label: "amounts", sub: "1000 values, 2 planted outliers", shape: "db" },
              { id: "z", label: "z = (x - mean) / std" },
              { id: "out", label: "flatnonzero(|z| > 4)", tone: "warning" },
              { id: "sel", label: "np.select", sub: "< 50 low · < 150 mid · else high" },
              { id: "uniq", label: "np.unique(..., return_counts=True)", tone: "result" },
            ],
            edges: [
              { from: "amt", to: "z" },
              { from: "z", to: "out" },
              { from: "amt", to: "sel" },
              { from: "sel", to: "uniq" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Bucket amounts and flag outliers",
            lang: "python",
            code: "import numpy as np\n\nrng = np.random.default_rng(42)\namounts = np.round(rng.normal(100, 20, size=1000), 2)\namounts[[10, 20]] = [900.0, -50.0]\n\nz = (amounts - amounts.mean()) / amounts.std()\noutliers = np.flatnonzero(np.abs(z) > 4)\nbuckets = np.select([amounts < 50, amounts < 150], [\"low\", \"mid\"], default=\"high\")\nlabels, counts = np.unique(buckets, return_counts=True)\nprint(\"outlier positions:\", outliers.tolist())\nprint(dict(zip(labels.tolist(), counts.tolist())))",
            run: "cpython",
            output: { kind: "text", text: "outlier positions: [10, 20]\n{'high': 7, 'low': 8, 'mid': 985}" },
            walkthrough: [
              { lines: [3, 5], md: "Seeded generator for reproducible data; plant 900 and -50 at positions 10 and 20." },
              { lines: [7, 8], md: "Z-scores for all 1,000 values at once; only the planted values exceed 4." },
              { lines: [9, 9], md: "`np.select` is SQL's CASE WHEN: first true condition wins, else the default." },
              { lines: [10, 12], md: "Count each bucket." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "7",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Basic slice a[1:3] = view", tone: "warning",
            blocks: [{ type: "array", name: "a after s[0] = 99", values: [0, 99, 2, 3, 4], dtype: "int64", highlight: { cells: [[1]], tone: "warning" } }],
          },
          right: {
            title: "Boolean mask a[a > 3] = copy", tone: "result",
            blocks: [{ type: "array", name: "a after m[:] = -1", values: [0, 99, 2, 3, 4], dtype: "int64" }],
          },
          verdict: "Writing through a view changes the original; writing to a mask's copy does not. Need independence? `.copy()`.",
        },
        {
          type: "example",
          example: {
            title: "Views, NaN comparisons, NaN needs floats, int8 overflow",
            lang: "python",
            code: "import numpy as np\n\na = np.arange(5)\ns = a[1:3]                  # basic slice: a view\ns[0] = 99\nprint(a, np.shares_memory(a, s))\nm = a[a > 3]                # boolean mask: a copy\nm[:] = -1\nprint(a, np.shares_memory(a, m))\n\nprint(np.nan == np.nan, np.isnan(np.array([1.0, np.nan])))\nprint(np.array([1, None, 3], dtype=float), np.array([1, 2, 3]).dtype)\nprint(np.array([100, 120], dtype=np.int8) + np.int8(100))   # wraps around\nneg = np.array([-2, 5, -1])\nprint(np.where(neg < 0, 0, neg), np.clip(neg, 0, None))",
            run: "cpython",
            output: { kind: "text", text: "[ 0 99  2  3  4] True\n[ 0 99  2  3  4] False\nFalse [False  True]\n[ 1. nan  3.] int64\n[-56 -36]\n[0 5 0] [0 5 0]" },
            walkthrough: [
              { lines: [3, 6], md: "Changing the slice changed `a`: they share memory." },
              { lines: [7, 9], md: "The mask made a copy: `a` is unchanged." },
              { lines: [11, 11], md: "`nan == nan` is False: always test with `np.isnan`." },
              { lines: [12, 12], md: "Exercise 2: `None` becomes NaN only in a float array; ints default to `int64`." },
              { lines: [13, 13], md: "`int8` holds -128..127: 100 + 100 silently wraps to -56." },
              { lines: [14, 15], md: "Exercise 1: replace negatives with 0, no loop." },
            ],
          },
        },
        {
          type: "compare",
          left: {
            title: "Avoid", tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: [
              "Python loops over arrays instead of vectorised operations.",
              "Modifying a slice and accidentally changing the original.",
              "`a == np.nan`: always False.",
              "Mixed types creating `object` arrays that lose all speed.",
              "Integer overflow with small dtypes such as `int8`.",
            ] }],
          },
          right: {
            title: "Do", tone: "result",
            blocks: [{ type: "bullets", style: "check", items: [
              "Smallest **safe** dtype (`float32`, `int32`) for large arrays.",
              "Preallocate with `np.empty` instead of appending in a loop.",
              "`np.random.default_rng(seed)` for reproducible tests.",
              "Tabular work in pandas; NumPy for numeric kernels.",
            ] }],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: [
        "Exercises",
        "Interview questions",
        "Why is a NumPy array faster than a Python list?",
        "What is broadcasting?",
        "What is the difference between a view and a copy?",
        "How do you implement CASE WHEN in NumPy?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Replace negatives with 0 without a loop.", md: "`np.where(a < 0, 0, a)` or `np.clip(a, 0, None)` (run in section 7)." },
            { title: "Why can a float array hold NaN but an int array cannot?", md: "`NaN` is a float value. Integer dtypes have no missing-value marker, so pandas upcasts to float or uses nullable `Int64`." },
            { title: "Shape of `np.ones((3, 1)) + np.ones(4)`?", md: "`(3, 4)` by broadcasting (run in section 2)." },
            { title: "Why is an array faster than a list?", md: "Contiguous values with one dtype, processed by compiled loops: no per-element Python object overhead." },
            { title: "What is broadcasting?", md: "Arrays of different shapes combine by virtually repeating dimensions of size 1, without copying data." },
            { title: "View vs copy?", md: "A view shares memory with the original (basic slicing); a copy owns new memory (boolean or fancy indexing, `.copy()`)." },
            { title: "CASE WHEN in NumPy?", md: "`np.where(cond, a, b)` for two branches, `np.select(conditions, choices, default)` for many." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`ndarray`: one dtype, fixed shape, contiguous memory.",
    "Vectorise; avoid Python loops.",
    "Masks: `a[a > 0]`; branches: `np.where`, `np.select`.",
    "NaN is float only; use `np.isnan`, `np.nanmean`.",
    "Slices are views; masks are copies.",
    "Broadcasting aligns trailing dimensions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn as the pandas-on-NumPy architecture diagram in section 5." }],
});
