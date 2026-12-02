---
id: PY-156
title: Idempotent Upsert of a Batch
slug: pandas-idempotent-upsert
difficulty: Hard
category: etl
skill: incremental
description: Merge an incoming batch into an existing table by key so that loading the same batch twice changes nothing.
topic: python-pandas
concepts: upsert, idempotency, concat, drop_duplicates
time: O((n + m) log (n + m))
space: O(n + m)
minutes: 20
---

## Scenario

A nightly job loads a batch of changed rows into a table. When the scheduler retries after a crash the same batch arrives again, so the load must give the same table no matter how many times it runs.

## Problem

Write `def upsert(existing: pd.DataFrame, incoming: pd.DataFrame, key: str = "id") -> pd.DataFrame`. Both frames have the same columns. Return the rows of `existing` and `incoming` combined so that every key appears once: a row from `incoming` replaces the whole row of `existing` with the same key (even when its other values are missing), and if `incoming` repeats a key the last occurrence wins. Sort by `key` ascending, use a fresh index, and keep the columns of `existing`. Running the upsert a second time with the same `incoming` must return an identical frame.

## Objective

Combine existing and incoming rows by key, incoming wins (last duplicate wins), sorted and re-indexed, and safe to run twice.

## Input format

Two DataFrames with the same columns, and the key column name.

## Output format

One DataFrame with one row per key, sorted by key.

## Constraints

- A key from incoming replaces the whole existing row
- The last duplicate inside incoming wins
- upsert(upsert(e, i), i) equals upsert(e, i)
- Either frame may be empty

## Examples

```
existing: (1, a) (2, b)     incoming: (2, B) (3, C) (3, D)
->  1 a / 2 B / 3 D
```

## Hints

- `pd.concat([existing, incoming])` puts incoming rows after existing rows.
- `drop_duplicates(subset=key, keep="last")` then keeps the incoming version.
- Handle an empty frame before `concat` so the column types are not changed.

## Why it matters

Idempotent writes are what make retries and backfills safe. The same rule is `INSERT ... ON CONFLICT DO UPDATE` or `MERGE` in a warehouse.

```task
{
  "id": "pandas-idempotent-upsert",
  "title": "Idempotent Upsert of a Batch",
  "type": "python",
  "instructions": "Write `def upsert(existing: pd.DataFrame, incoming: pd.DataFrame, key: str = \"id\") -> pd.DataFrame`. Both frames have the same columns. Return the rows of `existing` and `incoming` combined so that every key appears once: a row from `incoming` replaces the whole row of `existing` with the same key (even when its other values are missing), and if `incoming` repeats a key the last occurrence wins. Sort by `key` ascending, use a fresh index, and keep the columns of `existing`. Running the upsert a second time with the same `incoming` must return an identical frame.",
  "starter": "import pandas as pd\n\ndef upsert(existing: pd.DataFrame, incoming: pd.DataFrame, key: str = \"id\") -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef upsert(existing: pd.DataFrame, incoming: pd.DataFrame, key: str = \"id\") -> pd.DataFrame:\n    cols = list(existing.columns)\n    parts = [f[cols] for f in (existing, incoming) if not f.empty]\n    if not parts:\n        return existing[cols].reset_index(drop=True)\n    both = pd.concat(parts, ignore_index=True)\n    out = both.drop_duplicates(subset=key, keep=\"last\")\n    return out.sort_values(key).reset_index(drop=True)\n",
  "tests": "import pandas as pd\nexisting = pd.DataFrame({\"id\": [1, 2], \"name\": [\"a\", \"b\"], \"score\": [1.0, 2.0]})\nincoming = pd.DataFrame({\"id\": [2, 3, 3], \"name\": [\"B\", \"C\", \"D\"], \"score\": [20.0, 30.0, 31.0]})\nr = upsert(existing, incoming)\nassert r[\"id\"].tolist() == [1, 2, 3]\nassert r[\"name\"].tolist() == [\"a\", \"B\", \"D\"]\nassert r[\"score\"].tolist() == [1.0, 20.0, 31.0]\nassert list(r.index) == [0, 1, 2]\n",
  "hidden": "pd.testing.assert_frame_equal(upsert(r, incoming), r)\npd.testing.assert_frame_equal(upsert(upsert(existing, incoming), incoming), r)\nblank = pd.DataFrame({\"id\": [1, 4], \"name\": [None, \"d\"], \"score\": [None, 4.0]})\nb = upsert(existing, blank)\nassert b[\"id\"].tolist() == [1, 2, 4] and pd.isna(b[\"name\"].iloc[0]) and pd.isna(b[\"score\"].iloc[0]) and b[\"name\"].iloc[1] == \"b\"\nassert upsert(existing.iloc[0:0], incoming)[\"id\"].tolist() == [2, 3]\nassert upsert(existing.iloc[0:0], incoming)[\"name\"].tolist() == [\"B\", \"D\"]\npd.testing.assert_frame_equal(upsert(existing, incoming.iloc[0:0]), existing)\nassert upsert(existing.iloc[0:0], incoming.iloc[0:0]).empty\nunsorted = pd.DataFrame({\"id\": [9, 4], \"name\": [\"x\", \"y\"], \"score\": [0.0, 1.0]})\nassert upsert(existing, unsorted)[\"id\"].tolist() == [1, 2, 4, 9]\nassert existing[\"name\"].tolist() == [\"a\", \"b\"] and len(incoming) == 3\n",
  "explanation": "Concatenating existing then incoming and keeping the last row per key makes incoming rows win, and a duplicate inside incoming resolves to its last occurrence. Because the result depends only on the set of keys and the winning rows, applying the same batch again produces the same frame, which is what makes the load idempotent."
}
```
