---
id: PY-167
title: Rows from Column Lists
slug: rows-from-columns
difficulty: Easy
category: fundamentals
skill: transformation
description: Turn a dictionary of equal-length column lists into a list of row dictionaries with zip.
topic: python-comprehensions
concepts: zip, dict comprehension, list comprehension, validation
time: O(n * c)
space: O(n * c)
minutes: 8
---

## Scenario

A columnar API returns `{"id": [1, 2], "name": ["a", "b"]}`: one list per column. The loader wants one dictionary per row, and a response whose columns have different lengths must be rejected, not silently cut short.

## Problem

Write `def rows_from_columns(columns: dict) -> list[dict]` that turns a dict of column name to list into a list of row dicts, in order: `{"id": [1, 2], "name": ["a", "b"]}` becomes `[{"id": 1, "name": "a"}, {"id": 2, "name": "b"}]`. If the lists do not all have the same length raise `ValueError`. An empty dict, or columns with no values, give an empty list.

## Objective

Convert column lists to row dicts with zip and a comprehension, rejecting columns of different lengths.

## Input format

A dict mapping column names to lists.

## Output format

A list of dicts, one per row.

## Constraints

- Row order follows the lists
- Different lengths raise ValueError (zip would truncate silently)
- No columns, or empty columns, give []

## Examples

```
rows_from_columns({"id": [1, 2], "name": ["a", "b"]})
  ->  [{"id": 1, "name": "a"}, {"id": 2, "name": "b"}]
```

## Hints

- `zip(*columns.values())` yields one tuple per row.
- `dict(zip(names, row))` builds each row dict.
- `zip` stops at the shortest list: check the lengths first.

## Why it matters

`zip` stops at the shortest input without a warning, which turns a short column into silently missing rows. Checking lengths first is the defensive version.

```task
{
  "id": "rows-from-columns",
  "title": "Rows from Column Lists",
  "type": "python",
  "instructions": "Write `def rows_from_columns(columns: dict) -> list[dict]` that turns a dict of column name to list into a list of row dicts, in order: `{\"id\": [1, 2], \"name\": [\"a\", \"b\"]}` becomes `[{\"id\": 1, \"name\": \"a\"}, {\"id\": 2, \"name\": \"b\"}]`. If the lists do not all have the same length raise `ValueError`. An empty dict, or columns with no values, give an empty list.",
  "starter": "def rows_from_columns(columns: dict) -> list:\n    raise NotImplementedError\n",
  "solution": "def rows_from_columns(columns: dict) -> list:\n    if len({len(values) for values in columns.values()}) > 1:\n        raise ValueError(\"columns have different lengths\")\n    names = list(columns)\n    return [dict(zip(names, row)) for row in zip(*columns.values())]\n",
  "tests": "assert rows_from_columns({\"id\": [1, 2], \"name\": [\"a\", \"b\"]}) == [{\"id\": 1, \"name\": \"a\"}, {\"id\": 2, \"name\": \"b\"}]\nassert rows_from_columns({}) == []\nassert rows_from_columns({\"x\": [7]}) == [{\"x\": 7}]\n",
  "hidden": "assert rows_from_columns({\"id\": [], \"name\": []}) == []\nassert rows_from_columns({\"a\": [None, 0], \"b\": [\"\", False]}) == [{\"a\": None, \"b\": \"\"}, {\"a\": 0, \"b\": False}]\nr = rows_from_columns({\"k\": [1, 2, 3], \"v\": [\"x\", \"y\", \"z\"]})\nassert [row[\"k\"] for row in r] == [1, 2, 3] and list(r[0]) == [\"k\", \"v\"]\nr[0][\"k\"] = 99\nassert rows_from_columns({\"k\": [1, 2, 3], \"v\": [\"x\", \"y\", \"z\"]})[0][\"k\"] == 1\nfor bad in ({\"a\": [1, 2], \"b\": [1]}, {\"a\": [], \"b\": [1]}, {\"a\": [1], \"b\": [1], \"c\": []}):\n    try:\n        rows_from_columns(bad)\n        raise AssertionError(\"expected ValueError\")\n    except ValueError:\n        pass\n",
  "explanation": "`zip(*columns.values())` transposes the lists into row tuples and `dict(zip(names, row))` labels each one. Because `zip` stops at the shortest list, the lengths are compared first so a short column raises instead of dropping rows."
}
```
