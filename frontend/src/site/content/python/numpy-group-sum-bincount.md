---
id: PY-162
title: Group Totals with bincount
slug: numpy-group-sum-bincount
difficulty: Medium
category: advanced
skill: aggregation
description: Sum values per integer group id with np.bincount, keeping empty groups and rejecting out-of-range ids.
topic: python-numpy
concepts: np.bincount, weights, group-by without pandas, validation
time: O(n + g)
space: O(g)
minutes: 15
---

## Scenario

A batch job has one row per event with a numeric shard id (0 to g-1) and a size in bytes. It needs the total bytes per shard, including shards that received nothing, as fast as possible and without building a DataFrame.

## Problem

Write `def sum_by_group(group_ids, values, n_groups: int) -> np.ndarray` returning a float array of length `n_groups` where item `g` is the sum of `values` whose group id is `g`. Groups with no rows have `0.0`. NaN values count as 0. Raise `ValueError` if `group_ids` and `values` have different lengths or if any group id is below 0 or at least `n_groups`. Use `np.bincount` with weights, no Python loops.

## Objective

Total the values per integer group id with np.bincount, with zeros for empty groups, NaN as 0 and validation of ids.

## Input format

Group ids, values of the same length, and the number of groups.

## Output format

A float array of length n_groups.

## Constraints

- No Python loops
- Empty groups are 0.0
- NaN values count as 0
- Out-of-range ids or mismatched lengths raise ValueError

## Examples

```
sum_by_group([0, 2, 0], [1.5, 4, 2.5], 4)  ->  [4.0, 0.0, 4.0, 0.0]
```

## Hints

- `np.bincount` with a `weights` array adds up the weights for each integer id, and its `minlength` option makes empty groups show up as 0.
- Replace NaN with 0 first: `np.where(np.isnan(v), 0.0, v)`.
- Check the range of the ids before calling bincount.

## Why it matters

`bincount` is the fastest way to do a group-by sum on small integer keys, and it shows how much of pandas is built on a few array primitives.

```task
{
  "id": "numpy-group-sum-bincount",
  "title": "Group Totals with bincount",
  "type": "python",
  "instructions": "Write `def sum_by_group(group_ids, values, n_groups: int) -> np.ndarray` returning a float array of length `n_groups` where item `g` is the sum of `values` whose group id is `g`. Groups with no rows have `0.0`. NaN values count as 0. Raise `ValueError` if `group_ids` and `values` have different lengths or if any group id is below 0 or at least `n_groups`. Use `np.bincount` with weights, no Python loops.",
  "starter": "import numpy as np\n\ndef sum_by_group(group_ids, values, n_groups: int) -> np.ndarray:\n    raise NotImplementedError\n",
  "solution": "import numpy as np\n\ndef sum_by_group(group_ids, values, n_groups: int) -> np.ndarray:\n    g = np.asarray(group_ids, dtype=int)\n    v = np.asarray(values, dtype=float)\n    if g.shape != v.shape:\n        raise ValueError(\"group_ids and values must have the same length\")\n    if g.size and (g.min() < 0 or g.max() >= n_groups):\n        raise ValueError(\"group id out of range\")\n    v = np.where(np.isnan(v), 0.0, v)\n    return np.bincount(g, weights=v, minlength=n_groups).astype(float)\n",
  "tests": "import numpy as np\nr = sum_by_group([0, 2, 0], [1.5, 4, 2.5], 4)\nassert isinstance(r, np.ndarray) and r.tolist() == [4.0, 0.0, 4.0, 0.0]\nassert sum_by_group([1, 1], [1, 2], 2).tolist() == [0.0, 3.0]\n",
  "hidden": "assert sum_by_group([], [], 3).tolist() == [0.0, 0.0, 0.0]\nassert sum_by_group([0, 0], [np.nan, 5], 1).tolist() == [5.0]\nassert sum_by_group([2], [-1.5], 3).tolist() == [0.0, 0.0, -1.5]\nfor ids, vals, n in (([3], [1], 3), ([-1], [1], 3), ([0, 1], [1], 2)):\n    try:\n        sum_by_group(ids, vals, n)\n        raise AssertionError(\"expected ValueError\")\n    except ValueError:\n        pass\nrng = np.arange(500000) % 7\ntot = sum_by_group(rng, np.ones(500000), 7)\nassert tot.sum() == 500000.0 and len(tot) == 7 and tot[0] == 71429.0\n",
  "explanation": "`np.bincount(ids, weights=values, minlength=n)` adds each weight to the slot of its id, which is a group-by sum in one pass, and `minlength` keeps the empty groups as zeros. Validating the ids first turns a silent wrong total or an obscure error into a clear message."
}
```
