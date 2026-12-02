---
id: PY-158
title: Null Report by Column
slug: pandas-null-report
difficulty: Easy
category: processing
skill: validation
description: Report how many values are missing in each column and what percentage of the rows that is.
topic: python-pandas
concepts: isna, sum, percentages, empty frames
time: O(n * c)
space: O(c)
minutes: 10
---

## Scenario

Before loading a new extract, the team wants a one-glance report of which columns have missing values and how bad it is, worst first.

## Problem

Write `def null_report(df: pd.DataFrame) -> pd.DataFrame` returning a frame with columns `column`, `nulls` (count of missing values) and `pct` (`nulls / number of rows * 100`, rounded to 1 place) for the columns that have at least one missing value. Sort by `nulls` descending, then `column` ascending, with a fresh index. If the frame has no rows, or no column has a missing value, return an empty frame with these three columns.

## Objective

List each column that has missing values with its count and percentage, worst first, handling frames with no rows.

## Input format

A DataFrame.

## Output format

A DataFrame with columns column, nulls and pct.

## Constraints

- Only columns with at least one missing value appear
- A frame with no rows returns an empty report, not a division error
- Ties on nulls sort by column name

## Examples

```
a: 1, None, 3    b: None, None, 1    c: 1, 2, 3
->  column nulls pct
    b      2     66.7
    a      1     33.3
```

## Hints

- `df.isna().sum()` counts the missing values per column.
- Keep only counts above zero before building the report.
- Check `len(df) == 0` first.

## Why it matters

A null report is the first data quality check on any new table, and it must not crash on an empty extract.

```task
{
  "id": "pandas-null-report",
  "title": "Null Report by Column",
  "type": "python",
  "instructions": "Write `def null_report(df: pd.DataFrame) -> pd.DataFrame` returning a frame with columns `column`, `nulls` (count of missing values) and `pct` (`nulls / number of rows * 100`, rounded to 1 place) for the columns that have at least one missing value. Sort by `nulls` descending, then `column` ascending, with a fresh index. If the frame has no rows, or no column has a missing value, return an empty frame with these three columns.",
  "starter": "import pandas as pd\n\ndef null_report(df: pd.DataFrame) -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef null_report(df: pd.DataFrame) -> pd.DataFrame:\n    cols = [\"column\", \"nulls\", \"pct\"]\n    if len(df) == 0:\n        return pd.DataFrame(columns=cols)\n    counts = df.isna().sum()\n    counts = counts[counts > 0]\n    out = pd.DataFrame({\"column\": list(counts.index), \"nulls\": counts.values, \"pct\": (counts.values / len(df) * 100).round(1)})\n    return out.sort_values([\"nulls\", \"column\"], ascending=[False, True]).reset_index(drop=True)[cols]\n",
  "tests": "import pandas as pd\ndf = pd.DataFrame({\"a\": [1, None, 3], \"b\": [None, None, 1], \"c\": [1, 2, 3]})\nr = null_report(df)\nassert list(r.columns) == [\"column\", \"nulls\", \"pct\"]\nassert r[\"column\"].tolist() == [\"b\", \"a\"]\nassert r[\"nulls\"].tolist() == [2, 1]\nassert r[\"pct\"].tolist() == [66.7, 33.3]\n",
  "hidden": "assert null_report(df.iloc[0:0]).empty and list(null_report(df.iloc[0:0]).columns) == [\"column\", \"nulls\", \"pct\"]\nclean = null_report(pd.DataFrame({\"x\": [1, 2]}))\nassert clean.empty and list(clean.columns) == [\"column\", \"nulls\", \"pct\"]\ntie = null_report(pd.DataFrame({\"z\": [None, 1], \"m\": [None, 2], \"k\": [1, 2]}))\nassert tie[\"column\"].tolist() == [\"m\", \"z\"] and tie[\"pct\"].tolist() == [50.0, 50.0]\nallnull = null_report(pd.DataFrame({\"a\": [None, None, None, None]}))\nassert allnull[\"nulls\"].tolist() == [4] and allnull[\"pct\"].tolist() == [100.0]\nmixed = null_report(pd.DataFrame({\"s\": [\"x\", None, \"y\"], \"d\": pd.to_datetime([\"2024-01-01\", None, None])}))\nassert mixed[\"column\"].tolist() == [\"d\", \"s\"] and mixed[\"nulls\"].tolist() == [2, 1]\nassert list(r.index) == [0, 1]\n",
  "explanation": "`isna().sum()` counts missing values per column, and filtering counts above zero keeps only the columns worth reporting. The explicit empty-frame check avoids dividing by a row count of zero."
}
```
