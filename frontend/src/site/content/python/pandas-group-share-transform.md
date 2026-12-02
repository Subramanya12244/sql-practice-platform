---
id: PY-153
title: Share of Department Payroll
slug: pandas-group-share-transform
difficulty: Medium
category: processing
skill: aggregation
description: Add per-department totals, shares and ranks to every row with groupby transform and rank.
topic: python-pandas
concepts: groupby transform, rank, window-style columns
time: O(n log n)
space: O(n)
minutes: 15
---

## Scenario

HR wants each employee's salary as a share of their department's payroll and their rank inside the department, without collapsing the table to one row per department.

## Problem

Write `def add_dept_stats(df: pd.DataFrame) -> pd.DataFrame` for columns `employee, dept, salary` (salary is never negative). Return a copy with three more columns, keeping the row order and the original index: `dept_total` (sum of `salary` in that row's department), `share` (`salary / dept_total` rounded to 3 places, `0.0` when `dept_total` is 0) and `rank` (1 for the highest salary in the department, equal salaries share the lowest rank, for example 1, 1, 3).

## Objective

Add department total, rounded share and a min-method rank to each row without changing the row order or index.

## Input format

A DataFrame with employee, dept and salary.

## Output format

A copy with dept_total, share and rank added.

## Constraints

- Row order and index are unchanged
- A department with total 0 gets share 0.0, never NaN
- Ties share the lowest rank (1, 1, 3)

## Examples

```
employee dept salary                  dept_total share rank
ann      A    300            ->       400        0.75  1
bob      A    100                     400        0.25  2
```

## Hints

- `df.groupby("dept")["salary"].transform("sum")` returns one value per original row.
- `groupby(...).rank(method="min", ascending=False)` gives 1, 1, 3 for ties.
- Replace a zero total with NaN before dividing, then `fillna(0.0)`.

## Why it matters

`transform` is how pandas does what SQL does with `SUM(...) OVER (PARTITION BY ...)`: a per-group value on every row, with no join back to a summary table.

```task
{
  "id": "pandas-group-share-transform",
  "title": "Share of Department Payroll",
  "type": "python",
  "instructions": "Write `def add_dept_stats(df: pd.DataFrame) -> pd.DataFrame` for columns `employee, dept, salary` (salary is never negative). Return a copy with three more columns, keeping the row order and the original index: `dept_total` (sum of `salary` in that row's department), `share` (`salary / dept_total` rounded to 3 places, `0.0` when `dept_total` is 0) and `rank` (1 for the highest salary in the department, equal salaries share the lowest rank, for example 1, 1, 3).",
  "starter": "import pandas as pd\n\ndef add_dept_stats(df: pd.DataFrame) -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef add_dept_stats(df: pd.DataFrame) -> pd.DataFrame:\n    out = df.copy()\n    grp = out.groupby(\"dept\")[\"salary\"]\n    out[\"dept_total\"] = grp.transform(\"sum\")\n    out[\"share\"] = (out[\"salary\"] / out[\"dept_total\"].where(out[\"dept_total\"] != 0)).fillna(0.0).round(3)\n    out[\"rank\"] = grp.rank(method=\"min\", ascending=False).astype(int)\n    return out\n",
  "tests": "import pandas as pd\ndf = pd.DataFrame({\"employee\": [\"ann\", \"bob\", \"cy\", \"di\"], \"dept\": [\"A\", \"B\", \"A\", \"B\"], \"salary\": [300, 100, 100, 100]})\nr = add_dept_stats(df)\nassert list(r.columns) == [\"employee\", \"dept\", \"salary\", \"dept_total\", \"share\", \"rank\"]\nassert r[\"dept_total\"].tolist() == [400, 200, 400, 200]\nassert r[\"share\"].tolist() == [0.75, 0.5, 0.25, 0.5]\nassert r[\"rank\"].tolist() == [1, 1, 2, 1]\n",
  "hidden": "odd = pd.DataFrame({\"employee\": list(\"abcd\"), \"dept\": [\"X\", \"X\", \"X\", \"Y\"], \"salary\": [50, 50, 10, 0]}, index=[10, 20, 30, 40])\no = add_dept_stats(odd)\nassert list(o.index) == [10, 20, 30, 40]\nassert o[\"rank\"].tolist() == [1, 1, 3, 1]\nassert o[\"share\"].tolist() == [0.455, 0.455, 0.091, 0.0]\nassert not o[\"share\"].isna().any()\nassert \"dept_total\" not in odd.columns\nz = add_dept_stats(pd.DataFrame({\"employee\": [\"a\", \"b\"], \"dept\": [\"Z\", \"Z\"], \"salary\": [0, 0]}))\nassert z[\"share\"].tolist() == [0.0, 0.0] and z[\"rank\"].tolist() == [1, 1]\ne = add_dept_stats(df.iloc[0:0])\nassert e.empty and list(e.columns) == [\"employee\", \"dept\", \"salary\", \"dept_total\", \"share\", \"rank\"]\n",
  "explanation": "`groupby(...).transform(\"sum\")` broadcasts each department's total back onto its rows, so the share is a plain element-wise division. `rank(method=\"min\")` gives tied salaries the same lowest rank, and masking a zero total avoids dividing by zero."
}
```
