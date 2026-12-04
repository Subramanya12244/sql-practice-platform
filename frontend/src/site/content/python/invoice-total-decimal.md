---
id: PY-163
title: Exact Invoice Total with Decimal
slug: invoice-total-decimal
difficulty: Easy
category: fundamentals
skill: validation
description: Add money amounts exactly with Decimal and round half up, instead of drifting with floats.
topic: python-variables-data-types
concepts: Decimal, float rounding, money, ROUND_HALF_UP
time: O(n)
space: O(1)
minutes: 10
---

## Scenario

A billing job adds the line amounts of an invoice and compares the total with the payment provider's figure. With floats, `0.1 + 0.2` is `0.30000000000000004` and `round(1.005, 2)` is `1.0`, so totals drift by a cent and reconciliation reports false mismatches.

## Problem

Write `def invoice_total(amounts: list[str]) -> str` where each amount is text such as `"19.99"` or `"-2.50"` (refunds are negative). Add them exactly with `decimal.Decimal` and return the total as text with exactly two decimals, rounding half up (away from zero on a tie: `"0.005"` gives `"0.01"`, `"-0.005"` gives `"-0.01"`). An empty list gives `"0.00"`, and a total that rounds to zero is `"0.00"`, never `"-0.00"`. Raise `ValueError` for any item that is not a finite number (`"abc"`, `""`, `"NaN"`, `"Infinity"`) or is not text.

## Objective

Sum amount strings exactly with Decimal, round half up to two decimals, and reject items that are not finite numbers.

## Input format

A list of strings.

## Output format

The total as a string with two decimals.

## Constraints

- Use Decimal, not float
- Round half up to 2 decimals
- A zero total prints as 0.00
- Invalid or non-finite items raise ValueError

## Examples

```
invoice_total(["0.10", "0.20"])      ->  "0.30"
invoice_total(["1.005"])            ->  "1.01"
invoice_total([])                   ->  "0.00"
```

## Hints

- Create values with `Decimal(text)`, never `Decimal(0.1)`: the float is already inexact.
- Round once, at the end, to two decimals with `quantize` and the half-up rounding mode, not per item.
- `Decimal("abc")` raises `decimal.InvalidOperation`, which is not a `ValueError`: convert it.

## Why it matters

Floats cannot represent most decimal fractions, so sums of money drift. Decimal (or integer cents) keeps totals exact, which is what a reconciliation needs.

```task
{
  "id": "invoice-total-decimal",
  "title": "Exact Invoice Total with Decimal",
  "type": "python",
  "instructions": "Write `def invoice_total(amounts: list[str]) -> str` where each amount is text such as `\"19.99\"` or `\"-2.50\"` (refunds are negative). Add them exactly with `decimal.Decimal` and return the total as text with exactly two decimals, rounding half up (away from zero on a tie: `\"0.005\"` gives `\"0.01\"`, `\"-0.005\"` gives `\"-0.01\"`). An empty list gives `\"0.00\"`, and a total that rounds to zero is `\"0.00\"`, never `\"-0.00\"`. Raise `ValueError` for any item that is not a finite number (`\"abc\"`, `\"\"`, `\"NaN\"`, `\"Infinity\"`) or is not text.",
  "starter": "from decimal import Decimal, InvalidOperation, ROUND_HALF_UP\n\ndef invoice_total(amounts: list) -> str:\n    raise NotImplementedError\n",
  "solution": "from decimal import Decimal, InvalidOperation, ROUND_HALF_UP\n\ndef invoice_total(amounts: list) -> str:\n    total = Decimal(\"0\")\n    for item in amounts:\n        try:\n            value = Decimal(item.strip())\n        except (InvalidOperation, AttributeError):\n            raise ValueError(f\"not an amount: {item!r}\")\n        if not value.is_finite():\n            raise ValueError(f\"not an amount: {item!r}\")\n        total += value\n    cents = total.quantize(Decimal(\"0.01\"), rounding=ROUND_HALF_UP)\n    if cents == 0:\n        cents = abs(cents)\n    return str(cents)\n",
  "tests": "assert invoice_total([\"0.10\", \"0.20\"]) == \"0.30\"\nassert invoice_total([\"19.99\", \"19.99\", \"19.99\"]) == \"59.97\"\nassert invoice_total([]) == \"0.00\"\nassert invoice_total([\"10.00\", \"-2.50\"]) == \"7.50\"\n",
  "hidden": "assert invoice_total([\"1.005\"]) == \"1.01\"\nassert invoice_total([\"0.005\"]) == \"0.01\"\nassert invoice_total([\"-0.005\"]) == \"-0.01\"\nassert invoice_total([\"0.004\", \"-0.004\"]) == \"0.00\"\nassert invoice_total([\"0.001\"]) == \"0.00\"\nassert invoice_total([\"0.10\"] * 1000) == \"100.00\"\nassert invoice_total([\" 5 \", \"0.5\"]) == \"5.50\"\nassert invoice_total([\"1234567890.12\", \"0.01\"]) == \"1234567890.13\"\nfor bad in ([\"abc\"], [\"\"], [\"NaN\"], [\"Infinity\"], [\"1.00\", \"oops\"], [None], [1.5]):\n    try:\n        invoice_total(bad)\n        raise AssertionError(f\"expected ValueError for {bad!r}\")\n    except ValueError:\n        pass\n",
  "explanation": "`Decimal` keeps decimal fractions exact, so adding thousands of `\"0.10\"` gives exactly `100.00`, and `quantize` with `ROUND_HALF_UP` rounds the way invoices do (`1.005` becomes `1.01`, where `round(1.005, 2)` gives `1.0`). `InvalidOperation` is converted to `ValueError` so callers handle one error type."
}
```
