---
id: PY-152
title: Merge with Key Validation
slug: pandas-merge-validate
difficulty: Medium
category: etl
skill: validation
description: Left-join orders to customers and refuse a customer table whose duplicate keys would multiply the order rows.
topic: python-pandas
concepts: pandas merge, validate, key uniqueness, fillna
time: O(n + m)
space: O(n + m)
minutes: 15
---

## Scenario

Orders must be enriched with the customer's region. Last week a duplicated customer row doubled the revenue of every order for that customer, and nobody noticed until the monthly report. The join now has to fail loudly when the key is not unique.

## Problem

Write `def attach_customers(orders: pd.DataFrame, customers: pd.DataFrame) -> pd.DataFrame`. `orders` has `order_id, customer_id, amount`; `customers` has `customer_id, region`. Return a left join of orders to customers on `customer_id` with the extra column `region`, keeping the order and the number of rows of `orders` and giving a fresh index. Orders whose customer is missing, or whose customer has no region, get `region = "UNKNOWN"`. If `customers` repeats a `customer_id`, raise `ValueError("duplicate customer_id in customers")` instead of returning rows.

## Objective

Left-join orders to customers, fill unknown regions, and raise when the customer key is duplicated so row counts never change.

## Input format

Two DataFrames: orders and customers.

## Output format

A DataFrame with the order columns plus `region`, one row per order.

## Constraints

- Row count and order of `orders` are preserved
- Duplicate `customer_id` in `customers` raises ValueError
- A missing customer or region becomes "UNKNOWN"

## Examples

```
orders: (1, c1, 10) (2, c9, 5)      customers: (c1, EU)
->  order_id customer_id amount region
    1        c1          10     EU
    2        c9          5      UNKNOWN
```

## Hints

- `customers["customer_id"].duplicated().any()` finds a non-unique key before you merge.
- `merge(..., how="left", validate="many_to_one")` makes pandas check the key as well.
- Use `fillna("UNKNOWN")` after the merge.

## Why it matters

A join on a non-unique key silently multiplies rows and inflates every sum. Validating the key at the join is the cheapest data quality check in a pandas pipeline.

```task
{
  "id": "pandas-merge-validate",
  "title": "Merge with Key Validation",
  "type": "python",
  "instructions": "Write `def attach_customers(orders: pd.DataFrame, customers: pd.DataFrame) -> pd.DataFrame`. `orders` has `order_id, customer_id, amount`; `customers` has `customer_id, region`. Return a left join of orders to customers on `customer_id` with the extra column `region`, keeping the order and the number of rows of `orders` and giving a fresh index. Orders whose customer is missing, or whose customer has no region, get `region = \"UNKNOWN\"`. If `customers` repeats a `customer_id`, raise `ValueError(\"duplicate customer_id in customers\")` instead of returning rows.",
  "starter": "import pandas as pd\n\ndef attach_customers(orders: pd.DataFrame, customers: pd.DataFrame) -> pd.DataFrame:\n    raise NotImplementedError\n",
  "solution": "import pandas as pd\n\ndef attach_customers(orders: pd.DataFrame, customers: pd.DataFrame) -> pd.DataFrame:\n    if customers[\"customer_id\"].duplicated().any():\n        raise ValueError(\"duplicate customer_id in customers\")\n    out = orders.merge(customers[[\"customer_id\", \"region\"]], on=\"customer_id\", how=\"left\", validate=\"many_to_one\")\n    out[\"region\"] = out[\"region\"].fillna(\"UNKNOWN\")\n    return out\n",
  "tests": "import pandas as pd\norders = pd.DataFrame({\"order_id\": [1, 2, 3], \"customer_id\": [\"c1\", \"c9\", \"c2\"], \"amount\": [10.0, 5.0, 7.5]})\ncustomers = pd.DataFrame({\"customer_id\": [\"c2\", \"c1\"], \"region\": [\"US\", \"EU\"]})\nr = attach_customers(orders, customers)\nassert list(r.columns) == [\"order_id\", \"customer_id\", \"amount\", \"region\"]\nassert r[\"order_id\"].tolist() == [1, 2, 3]\nassert r[\"region\"].tolist() == [\"EU\", \"UNKNOWN\", \"US\"]\n",
  "hidden": "assert len(r) == len(orders) and list(r.index) == [0, 1, 2]\ndup = pd.DataFrame({\"customer_id\": [\"c1\", \"c1\"], \"region\": [\"EU\", \"US\"]})\ntry:\n    attach_customers(orders, dup)\n    raise AssertionError(\"expected ValueError\")\nexcept ValueError as e:\n    assert \"duplicate customer_id\" in str(e)\nnr = pd.DataFrame({\"customer_id\": [\"c1\"], \"region\": [None]})\nassert attach_customers(orders.iloc[:1], nr)[\"region\"].tolist() == [\"UNKNOWN\"]\ne = attach_customers(orders.iloc[0:0], customers)\nassert e.empty and list(e.columns) == [\"order_id\", \"customer_id\", \"amount\", \"region\"]\nreorder = orders.iloc[::-1]\nassert attach_customers(reorder, customers)[\"order_id\"].tolist() == [3, 2, 1]\nassert attach_customers(orders, customers.iloc[0:0])[\"region\"].tolist() == [\"UNKNOWN\"] * 3\n",
  "explanation": "The duplicate check runs before the merge, so a bad customer table raises instead of fanning rows out. `validate=\"many_to_one\"` makes pandas enforce the same rule on the join itself, and `fillna` labels orders with no matching region."
}
```
