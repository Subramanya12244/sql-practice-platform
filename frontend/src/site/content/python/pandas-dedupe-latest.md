---
id: PY-154
title: Latest Record per Key
slug: pandas-dedupe-latest
difficulty: Medium
category: etl
skill: deduplication
description: Keep the most recently updated row for each id, with a deterministic tie-break and a sorted result.
topic: python-pandas
concepts: sort_values, drop_duplicates, to_datetime, tie-breaking
time: O(n log n)
space: O(n)
minutes: 15
---

## Scenario

A change feed sends several versions of the same customer record. The warehouse table must hold exactly one row per customer: the latest version, and when two versions carry the same timestamp, the one that arrived later in the file.

## Problem

Write `def latest_per_id(df: pd.DataFrame) -> pd.DataFrame` for columns `id, updated_at, value` where `updated_at` holds text or datetimes. Keep one row per `id`: the row with the greatest `updated_at`; if two rows tie, keep the one that appears later in the input; a missing `updated_at` is older than any real timestamp. Return the rows sorted by `id` ascending with a fresh index and the same columns as the input.

## Objective

Keep the newest row per id (later input row wins ties, missing timestamps are oldest), sorted by id with a fresh index.

## Input format

A DataFrame with id, updated_at and value.

## Output format

A DataFrame with one row per id, same columns, sorted by id.

## Constraints

- Ties on updated_at keep the later input row
- A missing updated_at loses to any timestamp
- The input frame is not modified

## Examples

```
id updated_at  value
1  2024-01-01  a        ->  1  2024-01-03  c
1  2024-01-03  c            2  2024-01-02  b
2  2024-01-02  b
```

## Hints

- Parse `updated_at` with `pd.to_datetime`, and keep the original row position in a helper column.
- Sort by `["id", ts, position]` with `na_position="first"`, then `drop_duplicates("id", keep="last")`.
- Drop the helper columns and `reset_index(drop=True)` at the end.

## Why it matters

"Latest row per key" is the most common deduplication in incremental loads. Getting the tie-break explicit makes the result the same on every run.

```task
{
  "id": "pandas-dedupe-latest",
  "title": "Latest Record per Key",
  "type": "python",
  "instructions": "Write `def latest_per_id(df: pd.DataFrame) -> pd.DataFrame` for columns `id, updated_at, value` where `updated_at` holds text or datetimes. Keep one row per `id`: the row with the greatest `updated_at`; if two rows tie, keep the one that appears later in the input; a missing `updated_at` is older than any real timestamp. Return the rows sorted by `id` ascending with a fresh index and the same columns as the input.",
  "starter": "import pandas as pd\n\ndef latest_per_id(df: pd.DataFrame) -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef latest_per_id(df: pd.DataFrame) -> pd.DataFrame:\n    work = df.assign(_ts=pd.to_datetime(df[\"updated_at\"]), _pos=range(len(df)))\n    work = work.sort_values([\"id\", \"_ts\", \"_pos\"], na_position=\"first\")\n    out = work.drop_duplicates(\"id\", keep=\"last\").drop(columns=[\"_ts\", \"_pos\"])\n    return out.reset_index(drop=True)\n",
  "tests": "import pandas as pd\ndf = pd.DataFrame({\"id\": [2, 1, 1], \"updated_at\": [\"2024-01-02\", \"2024-01-01\", \"2024-01-03\"], \"value\": [\"b\", \"a\", \"c\"]})\nr = latest_per_id(df)\nassert list(r.columns) == [\"id\", \"updated_at\", \"value\"]\nassert r[\"id\"].tolist() == [1, 2]\nassert r[\"value\"].tolist() == [\"c\", \"b\"]\nassert list(r.index) == [0, 1]\n",
  "hidden": "tie = pd.DataFrame({\"id\": [1, 1, 1], \"updated_at\": [\"2024-05-01\"] * 3, \"value\": [\"first\", \"second\", \"third\"]})\nassert latest_per_id(tie)[\"value\"].tolist() == [\"third\"]\nmiss = pd.DataFrame({\"id\": [1, 1, 2], \"updated_at\": [\"2024-01-01\", None, None], \"value\": [\"real\", \"none\", \"only\"]})\nm = latest_per_id(miss)\nassert m[\"value\"].tolist() == [\"real\", \"only\"]\ndts = pd.DataFrame({\"id\": [3, 3], \"updated_at\": pd.to_datetime([\"2024-01-02\", \"2024-01-01\"]), \"value\": [\"new\", \"old\"]})\nassert latest_per_id(dts)[\"value\"].tolist() == [\"new\"]\nassert df[\"id\"].tolist() == [2, 1, 1] and list(df.columns) == [\"id\", \"updated_at\", \"value\"]\ne = latest_per_id(df.iloc[0:0])\nassert e.empty and list(e.columns) == [\"id\", \"updated_at\", \"value\"]\none = latest_per_id(df.iloc[:1])\nassert one[\"value\"].tolist() == [\"b\"] and list(one.index) == [0]\n",
  "explanation": "Sorting by id, timestamp and original position puts the winning row last in each id, so `drop_duplicates(keep=\"last\")` keeps it. The position column makes ties deterministic, and `na_position=\"first\"` treats a missing timestamp as the oldest."
}
```
