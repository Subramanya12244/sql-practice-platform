---
id: PY-155
title: Daily Revenue with Empty Days
slug: pandas-daily-resample
difficulty: Medium
category: processing
skill: aggregation
description: Resample timestamped sales to one total per calendar day, filling days with no sales with zero.
topic: python-pandas
concepts: resample, DatetimeIndex, time series, gaps
time: O(n log n)
space: O(n)
minutes: 15
---

## Scenario

A dashboard draws revenue per day. Sales arrive as timestamped rows in any order, and days with no sales must still appear as zero so the line does not skip from Monday to Thursday.

## Problem

Write `def daily_revenue(df: pd.DataFrame) -> pd.Series` for columns `ts` (ISO date-time text) and `amount`. Return a float Series named `revenue`, indexed by a daily `DatetimeIndex` named `date`, holding the sum of `amount` for each calendar day from the first day to the last day in the data, with `0.0` for days that have no rows. The input may be unsorted. For an empty frame return an empty float Series with the same name and an empty `DatetimeIndex` named `date`.

## Objective

Return one float total per calendar day between the first and last sale, with zero for days without sales.

## Input format

A DataFrame with ts (text) and amount.

## Output format

A float Series named revenue on a daily DatetimeIndex named date.

## Constraints

- Every day between the first and last timestamp appears
- Several rows on one day are summed
- Empty input gives an empty Series with the same name and index name

## Examples

```
2024-03-01 09:00  10     ->  2024-03-01  15.0
2024-03-01 17:30  5          2024-03-02  0.0
2024-03-03 08:00  4          2024-03-03  4.0
```

## Hints

- Convert `ts` with `pd.to_datetime` and use it as the index.
- `resample("D").sum()` creates the missing days and sums empty ones to 0.
- Give the result index the name `date` and the series the name `revenue` before you return it.

## Why it matters

Time-series reports break when days are missing. `resample` is the pandas tool for turning irregular events into a regular calendar.

```task
{
  "id": "pandas-daily-resample",
  "title": "Daily Revenue with Empty Days",
  "type": "python",
  "instructions": "Write `def daily_revenue(df: pd.DataFrame) -> pd.Series` for columns `ts` (ISO date-time text) and `amount`. Return a float Series named `revenue`, indexed by a daily `DatetimeIndex` named `date`, holding the sum of `amount` for each calendar day from the first day to the last day in the data, with `0.0` for days that have no rows. The input may be unsorted. For an empty frame return an empty float Series with the same name and an empty `DatetimeIndex` named `date`.",
  "starter": "import pandas as pd\n\ndef daily_revenue(df: pd.DataFrame) -> pd.Series:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef daily_revenue(df: pd.DataFrame) -> pd.Series:\n    if df.empty:\n        return pd.Series([], index=pd.DatetimeIndex([], name=\"date\"), dtype=\"float64\", name=\"revenue\")\n    work = df.assign(ts=pd.to_datetime(df[\"ts\"]), amount=df[\"amount\"].astype(float))\n    out = work.set_index(\"ts\")[\"amount\"].sort_index().resample(\"D\").sum()\n    out.index.name = \"date\"\n    out.name = \"revenue\"\n    return out\n",
  "tests": "import pandas as pd\ndf = pd.DataFrame({\"ts\": [\"2024-03-03 08:00\", \"2024-03-01 09:00\", \"2024-03-01 17:30\"], \"amount\": [4, 10, 5]})\nr = daily_revenue(df)\nassert r.name == \"revenue\" and r.index.name == \"date\"\nassert r.index.strftime(\"%Y-%m-%d\").tolist() == [\"2024-03-01\", \"2024-03-02\", \"2024-03-03\"]\nassert r.tolist() == [15.0, 0.0, 4.0]\n",
  "hidden": "one = daily_revenue(pd.DataFrame({\"ts\": [\"2024-12-31 23:59:59\"], \"amount\": [2.5]}))\nassert one.index.strftime(\"%Y-%m-%d\").tolist() == [\"2024-12-31\"] and one.tolist() == [2.5]\ngap = daily_revenue(pd.DataFrame({\"ts\": [\"2024-02-27\", \"2024-03-02\"], \"amount\": [1, 2]}))\nassert gap.index.strftime(\"%Y-%m-%d\").tolist() == [\"2024-02-27\", \"2024-02-28\", \"2024-02-29\", \"2024-03-01\", \"2024-03-02\"]\nassert gap.tolist() == [1.0, 0.0, 0.0, 0.0, 2.0]\ne = daily_revenue(df.iloc[0:0])\nassert len(e) == 0 and e.name == \"revenue\" and e.index.name == \"date\" and isinstance(e.index, pd.DatetimeIndex)\nassert e.dtype == \"float64\"\nassert df[\"ts\"].tolist()[0] == \"2024-03-03 08:00\"\nmid = daily_revenue(pd.DataFrame({\"ts\": [\"2024-03-01 00:00:00\", \"2024-03-01 23:59:59\", \"2024-03-02 00:00:00\"], \"amount\": [1, 1, 1]}))\nassert mid.tolist() == [2.0, 1.0]\n",
  "explanation": "Putting the timestamp on the index lets `resample(\"D\")` group by calendar day and create the days that have no rows, which sum to zero. 2024 is a leap year, so the hidden gap test also checks that 29 February appears."
}
```
