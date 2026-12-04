---
id: PY-157
title: Rolling Average per Store
slug: pandas-rolling-store-average
difficulty: Medium
category: processing
skill: transformation
description: Add a per-store rolling mean over the last N days of sales without mixing rows from different stores.
topic: python-pandas
concepts: groupby, rolling window, min_periods, sorting
time: O(n log n)
space: O(n)
minutes: 15
---

## Scenario

A retail team tracks a 3-day moving average of sales for every store. Rows arrive unsorted and mixed across stores, and the average for one store must never use another store's numbers.

## Problem

Write `def rolling_store_avg(df: pd.DataFrame, window: int = 3) -> pd.DataFrame` for columns `store, date, sales` (`date` is ISO text). Sort the rows by `store` and then by date, give a fresh index, keep the `date` text as it is, and add a column `avg`: the mean of `sales` over the current row and up to `window - 1` earlier rows of the same store, rounded to 2 places (at the start of a store's history use the rows that exist). Raise `ValueError` when `window` is less than 1.

## Objective

Sort by store and date and add a per-store rolling mean of the last `window` rows, rounded to 2 decimals.

## Input format

A DataFrame with store, date and sales, and the window size.

## Output format

A sorted DataFrame with an avg column.

## Constraints

- The window never crosses stores
- The first rows of a store average the rows that exist
- window < 1 raises ValueError
- The date column keeps its original text

## Examples

```
store A sales 10, 20, 60 (window 2)  ->  avg 10.0, 15.0, 40.0
```

## Hints

- Sort with a parsed date but keep the original column.
- Group by store and take a rolling mean over `window` rows that is allowed to start with fewer rows (`min_periods`); use `transform` so the result lines up with the original rows.
- Round after the rolling mean.

## Why it matters

Moving averages per entity are everywhere in monitoring and forecasting, and a window that leaks across groups is a classic silent bug.

```task
{
  "id": "pandas-rolling-store-average",
  "title": "Rolling Average per Store",
  "type": "python",
  "instructions": "Write `def rolling_store_avg(df: pd.DataFrame, window: int = 3) -> pd.DataFrame` for columns `store, date, sales` (`date` is ISO text). Sort the rows by `store` and then by date, give a fresh index, keep the `date` text as it is, and add a column `avg`: the mean of `sales` over the current row and up to `window - 1` earlier rows of the same store, rounded to 2 places (at the start of a store's history use the rows that exist). Raise `ValueError` when `window` is less than 1.",
  "starter": "import pandas as pd\n\ndef rolling_store_avg(df: pd.DataFrame, window: int = 3) -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef rolling_store_avg(df: pd.DataFrame, window: int = 3) -> pd.DataFrame:\n    if window < 1:\n        raise ValueError(\"window must be at least 1\")\n    out = df.assign(_d=pd.to_datetime(df[\"date\"])).sort_values([\"store\", \"_d\"]).drop(columns=\"_d\").reset_index(drop=True)\n    out[\"avg\"] = out.groupby(\"store\")[\"sales\"].transform(lambda s: s.rolling(window, min_periods=1).mean()).round(2)\n    return out\n",
  "tests": "import pandas as pd\ndf = pd.DataFrame({\"store\": [\"B\", \"A\", \"A\", \"A\", \"B\"], \"date\": [\"2024-01-02\", \"2024-01-03\", \"2024-01-01\", \"2024-01-02\", \"2024-01-01\"],\n                   \"sales\": [100, 60, 10, 20, 50]})\nr = rolling_store_avg(df, window=2)\nassert list(r.columns) == [\"store\", \"date\", \"sales\", \"avg\"]\nassert r[\"store\"].tolist() == [\"A\", \"A\", \"A\", \"B\", \"B\"]\nassert r[\"avg\"].tolist() == [10.0, 15.0, 40.0, 50.0, 75.0]\n",
  "hidden": "d = rolling_store_avg(df)\nassert d[\"avg\"].tolist() == [10.0, 15.0, 30.0, 50.0, 75.0]\nassert rolling_store_avg(df, window=1)[\"avg\"].tolist() == r[\"sales\"].tolist()\nassert rolling_store_avg(df, window=10)[\"avg\"].tolist() == [10.0, 15.0, 30.0, 50.0, 75.0]\nassert r[\"date\"].tolist() == [\"2024-01-01\", \"2024-01-02\", \"2024-01-03\", \"2024-01-01\", \"2024-01-02\"]\nassert list(r.index) == [0, 1, 2, 3, 4]\nfor bad in (0, -1):\n    try:\n        rolling_store_avg(df, window=bad)\n        raise AssertionError(\"expected ValueError\")\n    except ValueError:\n        pass\nfrac = rolling_store_avg(pd.DataFrame({\"store\": [\"A\"] * 3, \"date\": [\"2024-01-01\", \"2024-01-02\", \"2024-01-03\"], \"sales\": [1, 1, 2]}))\nassert frac[\"avg\"].tolist() == [1.0, 1.0, 1.33]\nassert rolling_store_avg(df.iloc[0:0]).empty\nassert df[\"store\"].tolist()[0] == \"B\" and \"avg\" not in df.columns\n",
  "explanation": "Sorting by store and parsed date puts each store's history in order, and `transform` applies `rolling` inside each store only, so windows cannot cross stores. `min_periods=1` makes the first rows average the rows that exist."
}
```
