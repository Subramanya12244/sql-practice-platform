---
id: PY-168
title: Day-over-Day Changes with zip
slug: daily-changes-zip
difficulty: Easy
category: processing
skill: transformation
description: Compute the change between consecutive readings with zip and a list comprehension, handling missing values.
topic: python-comprehensions
concepts: zip, slicing, list comprehension, None handling
time: O(n)
space: O(n)
minutes: 8
---

## Scenario

A metrics table holds one reading per day, in date order. The dashboard shows the change from the previous day, and a day with no reading (None) must show no change instead of crashing the whole report.

## Problem

Write `def daily_changes(points: list[tuple]) -> list[dict]` where `points` is a list of `(date, value)` pairs already in date order and `value` may be `None`. Return one dict `{"date": date, "change": change}` for every point except the first, where `change` is `value - previous value`, or `None` if either of the two values is `None`. Fewer than two points give an empty list.

## Objective

Pair each reading with the previous one using zip, returning the change or None when a value is missing.

## Input format

A list of (date, value) pairs in date order.

## Output format

A list of dicts with date and change, one per point after the first.

## Constraints

- The first point has no entry
- A missing value on either side gives change None
- 0 is a real value

## Examples

```
daily_changes([("d1", 10), ("d2", 14), ("d3", None)])
  ->  [{"date": "d2", "change": 4}, {"date": "d3", "change": None}]
```

## Hints

- `zip(points, points[1:])` gives (previous, current) pairs.
- Pair each point with the one before it, so every pair gives the current date and both values. For each pair build a dict with the current date and a change that is `None` when either value is `None`, otherwise current minus previous. With fewer than two points there are no pairs, so the empty list comes for free.
- Compare with `is None`, not truthiness: 0 is a real value.

## Why it matters

Pairing each item with its neighbour is how change, growth and gap detection start. `zip(x, x[1:])` is the idiom, and the None case is what keeps the report alive on messy data.

```task
{
  "id": "daily-changes-zip",
  "title": "Day-over-Day Changes with zip",
  "type": "python",
  "instructions": "Write `def daily_changes(points: list[tuple]) -> list[dict]` where `points` is a list of `(date, value)` pairs already in date order and `value` may be `None`. Return one dict `{\"date\": date, \"change\": change}` for every point except the first, where `change` is `value - previous value`, or `None` if either of the two values is `None`. Fewer than two points give an empty list.",
  "starter": "def daily_changes(points: list) -> list:\n    raise NotImplementedError\n",
  "solution": "def daily_changes(points: list) -> list:\n    return [\n        {\"date\": cur_date, \"change\": None if prev is None or cur is None else cur - prev}\n        for (_, prev), (cur_date, cur) in zip(points, points[1:])\n    ]\n",
  "tests": "assert daily_changes([(\"d1\", 10), (\"d2\", 14), (\"d3\", None)]) == [{\"date\": \"d2\", \"change\": 4}, {\"date\": \"d3\", \"change\": None}]\nassert daily_changes([(\"d1\", 1)]) == []\nassert daily_changes([]) == []\n",
  "hidden": "assert daily_changes([(\"a\", None), (\"b\", 5)]) == [{\"date\": \"b\", \"change\": None}]\nassert daily_changes([(\"a\", 0), (\"b\", 0)]) == [{\"date\": \"b\", \"change\": 0}]\nassert daily_changes([(\"a\", 5), (\"b\", 3)]) == [{\"date\": \"b\", \"change\": -2}]\nassert daily_changes([(\"a\", 1.5), (\"b\", 2.0), (\"c\", None), (\"d\", 4)]) == [\n    {\"date\": \"b\", \"change\": 0.5}, {\"date\": \"c\", \"change\": None}, {\"date\": \"d\", \"change\": None}]\nassert daily_changes([(\"a\", 7)]) == [] and daily_changes([]) == []\npts = [(\"a\", 1), (\"b\", 2), (\"c\", 4)]\ndaily_changes(pts)\nassert pts == [(\"a\", 1), (\"b\", 2), (\"c\", 4)]\nassert [d[\"change\"] for d in daily_changes([(i, i * i) for i in range(6)])] == [1, 3, 5, 7, 9]\n",
  "explanation": "`zip(points, points[1:])` walks the list in overlapping pairs, so each current reading sees the one before it. Testing `is None` keeps zero as a real reading, and the comprehension builds the result without index arithmetic."
}
```
