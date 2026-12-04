---
id: PY-161
title: Moving Sum with cumsum
slug: numpy-moving-sum
difficulty: Medium
category: advanced
skill: performance
description: Compute the sum of every window of k values in O(n) with a cumulative sum instead of a loop per window.
topic: python-numpy
concepts: cumsum, sliding windows, prefix sums, vectorisation
time: O(n)
space: O(n)
minutes: 15
---

## Scenario

A monitoring job needs the total number of requests in every 5-minute window of a minute-by-minute counter with millions of points. Summing each window separately is far too slow.

## Problem

Write `def moving_sum(values, k: int) -> np.ndarray` returning a float array with the sum of every window of `k` consecutive values, so the result has `len(values) - k + 1` items. Use a cumulative sum (prefix sums) and slicing, no Python loops. If `k` is larger than the number of values, return an empty float array. Raise `ValueError` when `k` is less than 1.

## Objective

Return the sum of each k-wide window using prefix sums in linear time, with empty and invalid cases handled.

## Input format

An array-like of numbers and the window size k.

## Output format

A float array of length n - k + 1.

## Constraints

- No Python loops
- k greater than n gives an empty array
- k < 1 raises ValueError

## Examples

```
moving_sum([1, 2, 3, 4], 2)  ->  [3.0, 5.0, 7.0]
```

## Hints

- Build prefix sums that start with a leading 0, so the sum of any window is the difference of two prefix entries.
- The sum of a window is `c[i + k] - c[i]`, which is `c[k:] - c[:-k]` for all windows.
- Check `k > len(x)` before slicing.

## Why it matters

Prefix sums turn "sum of a range" into two lookups. The same idea powers window functions, range queries and rolling metrics at scale.

```task
{
  "id": "numpy-moving-sum",
  "title": "Moving Sum with cumsum",
  "type": "python",
  "instructions": "Write `def moving_sum(values, k: int) -> np.ndarray` returning a float array with the sum of every window of `k` consecutive values, so the result has `len(values) - k + 1` items. Use a cumulative sum (prefix sums) and slicing, no Python loops. If `k` is larger than the number of values, return an empty float array. Raise `ValueError` when `k` is less than 1.",
  "starter": "import numpy as np\n\ndef moving_sum(values, k: int) -> np.ndarray:\n    raise NotImplementedError\n",
  "solution": "import numpy as np\n\ndef moving_sum(values, k: int) -> np.ndarray:\n    if k < 1:\n        raise ValueError(\"k must be at least 1\")\n    x = np.asarray(values, dtype=float)\n    if k > x.size:\n        return np.array([], dtype=float)\n    c = np.concatenate(([0.0], np.cumsum(x)))\n    return c[k:] - c[:-k]\n",
  "tests": "import numpy as np\nr = moving_sum([1, 2, 3, 4], 2)\nassert isinstance(r, np.ndarray) and r.tolist() == [3.0, 5.0, 7.0]\nassert moving_sum([5, 5, 5], 3).tolist() == [15.0]\nassert moving_sum([1, 2], 3).tolist() == []\n",
  "hidden": "assert moving_sum([4, 1, 7], 1).tolist() == [4.0, 1.0, 7.0]\nassert moving_sum([], 1).tolist() == []\nassert moving_sum([-1, 1, -1, 1], 2).tolist() == [0.0, 0.0, 0.0]\nfor bad in (0, -2):\n    try:\n        moving_sum([1, 2, 3], bad)\n        raise AssertionError(\"expected ValueError\")\n    except ValueError:\n        pass\nbig = np.arange(300000, dtype=float)\nm = moving_sum(big, 1000)\nassert len(m) == 299001 and m[0] == sum(range(1000)) and m[-1] == sum(range(299000, 300000))\nassert moving_sum(np.ones(10), 10).tolist() == [10.0]\nsrc = [1, 2, 3]\nmoving_sum(src, 2)\nassert src == [1, 2, 3]\n",
  "explanation": "With prefix sums `c`, the sum of the window starting at i is `c[i + k] - c[i]`, so one subtraction of two slices yields every window at once. That is linear in the input size, where summing each window separately would be n times k work."
}
```
