---
id: PY-160
title: Min-Max Scaling with NumPy
slug: numpy-minmax-scale
difficulty: Easy
category: processing
skill: transformation
description: Scale an array to the range 0 to 1 with vectorised NumPy, ignoring NaN and handling a constant array.
topic: python-numpy
concepts: NumPy vectorisation, nanmin, nanmax, np.where
time: O(n)
space: O(n)
minutes: 10
---

## Scenario

A feature pipeline rescales sensor readings to the range 0 to 1 before they reach a model. Some readings are missing (NaN), and some sensors send the same value every time.

## Problem

Write `def minmax_scale(values) -> np.ndarray` returning a float array of the same length where each value is `(x - min) / (max - min)`, with min and max taken over the values that are not NaN. NaN stays NaN. If all non-NaN values are equal (max equals min), they scale to `0.0`. An empty input returns an empty float array. Use NumPy operations, no Python loops.

## Objective

Rescale values to 0 to 1 using NaN-aware min and max, leave NaN as NaN, and map a constant input to zeros.

## Input format

An array-like of numbers that may contain NaN.

## Output format

A float NumPy array of the same length.

## Constraints

- NaN is ignored for min and max and stays NaN
- A constant input scales to 0.0 (no division by zero)
- No Python loops

## Examples

```
minmax_scale([2, 4, 6])  ->  [0.0, 0.5, 1.0]
minmax_scale([5, 5])     ->  [0.0, 0.0]
```

## Hints

- `np.nanmin` and `np.nanmax` skip NaN.
- Check `hi == lo` before dividing.
- `np.where(np.isnan(x), np.nan, 0.0)` keeps NaN positions in the constant case.

## Why it matters

Scaling is the first step of most numeric pipelines, and the constant-column and missing-value cases are exactly where naive code returns NaN or crashes.

```task
{
  "id": "numpy-minmax-scale",
  "title": "Min-Max Scaling with NumPy",
  "type": "python",
  "instructions": "Write `def minmax_scale(values) -> np.ndarray` returning a float array of the same length where each value is `(x - min) / (max - min)`, with min and max taken over the values that are not NaN. NaN stays NaN. If all non-NaN values are equal (max equals min), they scale to `0.0`. An empty input returns an empty float array. Use NumPy operations, no Python loops.",
  "starter": "import numpy as np\n\ndef minmax_scale(values) -> np.ndarray:\n    raise NotImplementedError\n",
  "solution": "import numpy as np\n\ndef minmax_scale(values) -> np.ndarray:\n    x = np.asarray(values, dtype=float)\n    if x.size == 0 or np.all(np.isnan(x)):\n        return x.copy()\n    lo, hi = np.nanmin(x), np.nanmax(x)\n    if hi == lo:\n        return np.where(np.isnan(x), np.nan, 0.0)\n    return (x - lo) / (hi - lo)\n",
  "tests": "import numpy as np\nr = minmax_scale([2, 4, 6])\nassert isinstance(r, np.ndarray) and r.dtype == float\nnp.testing.assert_allclose(r, [0.0, 0.5, 1.0])\nnp.testing.assert_allclose(minmax_scale([5, 5]), [0.0, 0.0])\nassert minmax_scale([]).tolist() == []\n",
  "hidden": "np.testing.assert_allclose(minmax_scale([1, np.nan, 3]), [0.0, np.nan, 1.0], equal_nan=True)\nnp.testing.assert_allclose(minmax_scale([np.nan, 7, 7]), [np.nan, 0.0, 0.0], equal_nan=True)\nassert np.isnan(minmax_scale([np.nan, np.nan])).all()\nnp.testing.assert_allclose(minmax_scale([-10, 0, 10]), [0.0, 0.5, 1.0])\nnp.testing.assert_allclose(minmax_scale([3]), [0.0])\nsrc = [3.0, 1.0, 2.0]\nminmax_scale(src)\nassert src == [3.0, 1.0, 2.0]\nbig = np.arange(200000, dtype=float)\nb = minmax_scale(big)\nassert b[0] == 0.0 and b[-1] == 1.0 and len(b) == 200000\n",
  "explanation": "`nanmin` and `nanmax` ignore missing readings, and the formula runs on the whole array at once. A zero range would divide by zero, so that case is handled first and returns zeros while keeping the NaN positions."
}
```
