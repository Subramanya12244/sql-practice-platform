---
id: PY-151
title: Fix DataFrame Dtypes
slug: pandas-fix-dtypes
difficulty: Easy
category: processing
skill: cleaning
description: Turn a DataFrame of text columns into proper integer, datetime, nullable integer and category columns.
topic: python-pandas
concepts: pandas dtypes, to_numeric, to_datetime, category
time: O(n)
space: O(n)
minutes: 10
---

## Scenario

A CSV export lands in pandas with every column as text. Downstream joins and date filters only work when the columns have real types, and a few cells are blank or malformed.

## Problem

Write `def fix_dtypes(df: pd.DataFrame) -> pd.DataFrame` for columns `order_id, order_date, qty, status`, all text. Return a new frame (do not change the input) with the same columns in the same order and these types: `order_id` as `int64`; `order_date` as datetime, parsed with the format `%Y-%m-%d`, where a blank or invalid date becomes `NaT`; `qty` as the nullable integer type `Int64`, where a blank or non-numeric value becomes `<NA>`; `status` as `category` after stripping spaces and lower-casing.

## Objective

Return a copy of the frame with int64, datetime, nullable Int64 and category columns, turning bad values into missing values instead of raising.

## Input format

A DataFrame whose four columns hold strings.

## Output format

A new DataFrame with the same columns and the four target dtypes.

## Constraints

- The input frame is not modified
- Bad dates and bad quantities become missing values, they do not raise
- An empty frame returns an empty frame with the same dtypes

## Examples

```
order_id  order_date  qty  status
"1"       "2024-01-05" "2"  " Shipped"      ->  1  2024-01-05  2     shipped
"2"       "bad"        ""   "NEW "          ->  2  NaT         <NA>  new
```

## Hints

- `pd.to_numeric(col, errors="coerce")` turns text it cannot read into NaN; `.astype("Int64")` then keeps missing values as `<NA>`.
- `pd.to_datetime(col, format="%Y-%m-%d", errors="coerce")` gives `NaT` for bad dates.
- Work on `df.copy()` so the caller's frame stays as it was.

## Why it matters

Typed columns are the first thing every pandas pipeline needs. Merges on a text key that looks like a number, string dates that sort wrongly and integers stored as floats are all dtype bugs that start here.

```task
{
  "id": "pandas-fix-dtypes",
  "title": "Fix DataFrame Dtypes",
  "type": "python",
  "instructions": "Write `def fix_dtypes(df: pd.DataFrame) -> pd.DataFrame` for columns `order_id, order_date, qty, status`, all text. Return a new frame (do not change the input) with the same columns in the same order and these types: `order_id` as `int64`; `order_date` as datetime, parsed with the format `%Y-%m-%d`, where a blank or invalid date becomes `NaT`; `qty` as the nullable integer type `Int64`, where a blank or non-numeric value becomes `<NA>`; `status` as `category` after stripping spaces and lower-casing.",
  "starter": "import pandas as pd\n\ndef fix_dtypes(df: pd.DataFrame) -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef fix_dtypes(df: pd.DataFrame) -> pd.DataFrame:\n    out = df.copy()\n    out[\"order_id\"] = pd.to_numeric(out[\"order_id\"]).astype(\"int64\")\n    out[\"order_date\"] = pd.to_datetime(out[\"order_date\"], format=\"%Y-%m-%d\", errors=\"coerce\")\n    out[\"qty\"] = pd.to_numeric(out[\"qty\"], errors=\"coerce\").astype(\"Int64\")\n    out[\"status\"] = out[\"status\"].str.strip().str.lower().astype(\"category\")\n    return out\n",
  "tests": "import pandas as pd\ndf = pd.DataFrame({\"order_id\": [\"1\", \"2\", \"3\"], \"order_date\": [\"2024-01-05\", \"bad\", \"2024-02-01\"],\n                   \"qty\": [\"2\", \"\", \"5\"], \"status\": [\" Shipped\", \"NEW \", \"shipped\"]})\nr = fix_dtypes(df)\nassert list(r.columns) == [\"order_id\", \"order_date\", \"qty\", \"status\"]\nassert pd.api.types.is_integer_dtype(r[\"order_id\"]) and r[\"order_id\"].tolist() == [1, 2, 3]\nassert pd.api.types.is_datetime64_any_dtype(r[\"order_date\"]) and r[\"order_date\"].isna().tolist() == [False, True, False]\nassert str(r[\"qty\"].dtype) == \"Int64\" and r[\"qty\"].isna().tolist() == [False, True, False]\nassert str(r[\"status\"].dtype) == \"category\"\n",
  "hidden": "assert r[\"qty\"].tolist()[0] == 2 and r[\"qty\"].tolist()[2] == 5\nassert r[\"status\"].tolist() == [\"shipped\", \"new\", \"shipped\"]\nassert sorted(r[\"status\"].cat.categories) == [\"new\", \"shipped\"]\nassert r[\"order_date\"].iloc[2] == pd.Timestamp(\"2024-02-01\")\nassert df[\"order_id\"].tolist() == [\"1\", \"2\", \"3\"] and df[\"status\"].tolist()[0] == \" Shipped\"\ne = fix_dtypes(df.iloc[0:0])\nassert e.empty and list(e.columns) == [\"order_id\", \"order_date\", \"qty\", \"status\"]\nassert str(e[\"qty\"].dtype) == \"Int64\" and str(e[\"status\"].dtype) == \"category\" and pd.api.types.is_datetime64_any_dtype(e[\"order_date\"])\nbad = fix_dtypes(pd.DataFrame({\"order_id\": [\"10\"], \"order_date\": [\"2024-02-30\"], \"qty\": [\"x\"], \"status\": [\"Ok\"]}))\nassert bad[\"order_date\"].isna().all() and bad[\"qty\"].isna().all() and bad[\"order_id\"].tolist() == [10]\n",
  "explanation": "`to_numeric(..., errors=\"coerce\")` and `to_datetime(..., errors=\"coerce\")` turn unreadable cells into missing values, and the nullable `Int64` type keeps a missing quantity as `<NA>` instead of forcing the whole column to float. Copying first leaves the caller's frame untouched."
}
```
