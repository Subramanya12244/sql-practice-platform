---
id: PY-159
title: Monthly Revenue Pivot
slug: pandas-monthly-pivot
difficulty: Medium
category: processing
skill: transformation
description: Pivot daily revenue into one row per category and one column per month, with zeros for empty cells.
topic: python-pandas
concepts: pivot_table, strftime, fill_value, reset_index
time: O(n log n)
space: O(n)
minutes: 15
---

## Scenario

Finance wants a wide table: one row per product category, one column per month, so they can paste it into a spreadsheet. Months with no sales for a category must show 0.

## Problem

Write `def monthly_pivot(df: pd.DataFrame) -> pd.DataFrame` for columns `category, date, revenue` (`date` is ISO text). Return a wide frame whose first column is `category` followed by one column per month named `YYYY-MM` in ascending order, holding the sum of `revenue`, with `0` where a category had no sales that month. Rows are sorted by `category`, the index is fresh, and the columns have no name. For an empty input return an empty frame with only the `category` column.

## Objective

Return category rows by YYYY-MM columns with summed revenue and zeros for gaps, sorted and with a plain index.

## Input format

A DataFrame with category, date and revenue.

## Output format

A wide DataFrame: category plus one column per month.

## Constraints

- Month columns are in ascending order
- Missing combinations are 0, not NaN
- Rows sorted by category
- Empty input gives only a category column

## Examples

```
books 2024-01-05 10 / books 2024-02-01 5 / toys 2024-02-03 7
->  category 2024-01 2024-02
    books    10      5
    toys     0       7
```

## Hints

- Add a `month` column with `pd.to_datetime(...).dt.strftime("%Y-%m")`.
- A pivot table over category and month that sums revenue and fills empty cells with 0 gives the wide shape; then make sure the month columns are in ascending order.
- Set `columns.name = None` and `reset_index()` to get a plain frame.

## Why it matters

Long-to-wide reshaping is a daily task for analysts, and the details (gaps, column order, header names) are what make it usable.

```task
{
  "id": "pandas-monthly-pivot",
  "title": "Monthly Revenue Pivot",
  "type": "python",
  "instructions": "Write `def monthly_pivot(df: pd.DataFrame) -> pd.DataFrame` for columns `category, date, revenue` (`date` is ISO text). Return a wide frame whose first column is `category` followed by one column per month named `YYYY-MM` in ascending order, holding the sum of `revenue`, with `0` where a category had no sales that month. Rows are sorted by `category`, the index is fresh, and the columns have no name. For an empty input return an empty frame with only the `category` column.",
  "starter": "import pandas as pd\n\ndef monthly_pivot(df: pd.DataFrame) -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef monthly_pivot(df: pd.DataFrame) -> pd.DataFrame:\n    if df.empty:\n        return pd.DataFrame(columns=[\"category\"])\n    work = df.assign(month=pd.to_datetime(df[\"date\"]).dt.strftime(\"%Y-%m\"))\n    wide = work.pivot_table(index=\"category\", columns=\"month\", values=\"revenue\", aggfunc=\"sum\", fill_value=0)\n    wide = wide.reindex(sorted(wide.columns), axis=1)\n    wide.columns.name = None\n    return wide.reset_index()\n",
  "tests": "import pandas as pd\ndf = pd.DataFrame({\"category\": [\"toys\", \"books\", \"books\", \"books\"], \"date\": [\"2024-02-03\", \"2024-01-05\", \"2024-02-01\", \"2024-01-20\"],\n                   \"revenue\": [7, 10, 5, 2]})\nr = monthly_pivot(df)\nassert list(r.columns) == [\"category\", \"2024-01\", \"2024-02\"]\nassert r[\"category\"].tolist() == [\"books\", \"toys\"]\nassert r[\"2024-01\"].tolist() == [12, 0]\nassert r[\"2024-02\"].tolist() == [5, 7]\n",
  "hidden": "assert list(r.index) == [0, 1] and r.columns.name is None\nwide = monthly_pivot(pd.DataFrame({\"category\": [\"a\", \"b\"], \"date\": [\"2024-11-30\", \"2023-12-01\"], \"revenue\": [1.5, 2.5]}))\nassert list(wide.columns) == [\"category\", \"2023-12\", \"2024-11\"]\nassert wide[\"2023-12\"].tolist() == [0, 2.5] and wide[\"2024-11\"].tolist() == [1.5, 0]\nassert not wide.isna().any().any()\ne = monthly_pivot(df.iloc[0:0])\nassert e.empty and list(e.columns) == [\"category\"]\none = monthly_pivot(df.iloc[:1])\nassert list(one.columns) == [\"category\", \"2024-02\"] and one[\"2024-02\"].tolist() == [7]\nassert df[\"category\"].tolist()[0] == \"toys\" and \"month\" not in df.columns\n",
  "explanation": "A `YYYY-MM` helper column groups by month, `pivot_table` sums revenue and fills gaps with 0, and sorting the column labels keeps the months in calendar order. Clearing the columns' name and resetting the index produces a plain table with `category` as the first column."
}
```
