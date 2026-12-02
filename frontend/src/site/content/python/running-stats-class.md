---
id: PY-170
title: Running Mean and Variance
slug: running-stats-class
difficulty: Medium
category: advanced
skill: aggregation
description: Track count, mean and variance of a stream in constant memory with Welford's method, and merge two trackers.
topic: python-oop
concepts: classes, properties, Welford's algorithm, merging partial results
time: O(1) per value
space: O(1)
minutes: 15
---

## Scenario

A pipeline cannot hold a day of readings in memory, but monitoring needs the mean and variance. Each worker keeps a small running tracker, and the coordinator merges the workers' trackers at the end.

## Problem

Write a class `RunningStats` with: `add(x)` to include one number; the attribute `count`; the properties `mean` and `variance` (population variance, the average squared distance from the mean); and `merge(other)` returning a new `RunningStats` for the combined data of `self` and `other` without changing either. Use constant memory (do not keep the values). `mean` and `variance` raise `ValueError` when no values were added.

## Objective

Maintain count, mean and population variance incrementally and combine two trackers into a new one.

## Input format

Numbers added one at a time; another RunningStats to merge.

## Output format

count, mean, variance, and a merged RunningStats.

## Constraints

- Constant memory: no list of values
- mean and variance raise ValueError when empty
- merge returns a new object and leaves both inputs unchanged
- Variance is the population variance (divide by count)

## Examples

```
s = RunningStats(); [s.add(x) for x in (2, 4, 6)]
s.count -> 3   s.mean -> 4.0   s.variance -> 2.6666...
```

## Hints

- Welford: `delta = x - mean; mean += delta / n; m2 += delta * (x - mean)`; the variance is `m2 / n`.
- Merging: `delta = b.mean - a.mean`; `mean = a.mean + delta * b.n / n`; `m2 = a.m2 + b.m2 + delta**2 * a.n * b.n / n`.
- Handle the case where both trackers are empty.

## Why it matters

Streaming statistics and mergeable partial aggregates are how distributed engines compute averages and variances without moving the data.

```task
{
  "id": "running-stats-class",
  "title": "Running Mean and Variance",
  "type": "python",
  "instructions": "Write a class `RunningStats` with: `add(x)` to include one number; the attribute `count`; the properties `mean` and `variance` (population variance, the average squared distance from the mean); and `merge(other)` returning a new `RunningStats` for the combined data of `self` and `other` without changing either. Use constant memory (do not keep the values). `mean` and `variance` raise `ValueError` when no values were added.",
  "starter": "class RunningStats:\n    def __init__(self):\n        raise NotImplementedError\n\n    def add(self, x):\n        raise NotImplementedError\n\n    @property\n    def mean(self):\n        raise NotImplementedError\n\n    @property\n    def variance(self):\n        raise NotImplementedError\n\n    def merge(self, other):\n        raise NotImplementedError\n",
  "solution": "class RunningStats:\n    def __init__(self):\n        self.count = 0\n        self._mean = 0.0\n        self._m2 = 0.0\n\n    def add(self, x):\n        self.count += 1\n        delta = x - self._mean\n        self._mean += delta / self.count\n        self._m2 += delta * (x - self._mean)\n\n    @property\n    def mean(self):\n        if self.count == 0:\n            raise ValueError(\"no values\")\n        return self._mean\n\n    @property\n    def variance(self):\n        if self.count == 0:\n            raise ValueError(\"no values\")\n        return self._m2 / self.count\n\n    def merge(self, other):\n        out = RunningStats()\n        out.count = self.count + other.count\n        if out.count == 0:\n            return out\n        delta = other._mean - self._mean\n        out._mean = self._mean + delta * other.count / out.count\n        out._m2 = self._m2 + other._m2 + delta * delta * self.count * other.count / out.count\n        return out\n",
  "tests": "s = RunningStats()\nfor x in (2, 4, 6):\n    s.add(x)\nassert s.count == 3\nassert abs(s.mean - 4.0) < 1e-9\nassert abs(s.variance - 8 / 3) < 1e-9\n",
  "hidden": "e = RunningStats()\nassert e.count == 0\nfor attr in (\"mean\", \"variance\"):\n    try:\n        getattr(e, attr)\n        raise AssertionError(\"expected ValueError\")\n    except ValueError:\n        pass\none = RunningStats()\none.add(5)\nassert one.mean == 5 and one.variance == 0\ndata = [1.5, -2.0, 7.25, 3.0, 3.0, 10.0, 0.5]\na, b = RunningStats(), RunningStats()\nfor x in data[:3]:\n    a.add(x)\nfor x in data[3:]:\n    b.add(x)\nm = a.merge(b)\nfull = RunningStats()\nfor x in data:\n    full.add(x)\nassert m.count == 7 and abs(m.mean - full.mean) < 1e-9 and abs(m.variance - full.variance) < 1e-9\nassert a.count == 3 and b.count == 4\nassert abs(a.mean - sum(data[:3]) / 3) < 1e-9\nassert a.merge(RunningStats()).count == 3 and abs(a.merge(RunningStats()).variance - a.variance) < 1e-9\nassert RunningStats().merge(RunningStats()).count == 0\nbig = RunningStats()\nfor i in range(100000):\n    big.add(1e9 + (i % 3))\nassert abs(big.variance - 2 / 3) < 1e-3\nassert not any(isinstance(v, (list, tuple, set, dict)) for v in vars(big).values())\n",
  "explanation": "Welford's update adjusts the mean and a running sum of squared deviations with each value, which stays accurate even for large offsets (`1e9 + small`), where the naive sum-of-squares formula loses all precision. Two trackers combine with the same idea (Chan's formula), so partial results from workers can be merged without the data."
}
```
