---
id: PY-164
title: Split an Amount into Cents
slug: split-cents-fairly
difficulty: Easy
category: fundamentals
skill: transformation
description: Divide an amount in integer cents into equal parts so that the parts add up exactly.
topic: python-variables-data-types
concepts: integer cents, divmod, remainder distribution
time: O(p)
space: O(p)
minutes: 8
---

## Scenario

A platform splits a 1.00 payout between three partners. 1.00 / 3 is 0.333... and rounding each share gives 0.99 in total, so a cent disappears. Storing money as integer cents and handing out the remainder fixes this.

## Problem

Write `def split_cents(total_cents: int, parts: int) -> list[int]` returning `parts` integers that add up to `total_cents` exactly and differ by at most 1. The first `total_cents % parts` shares get the extra cent, so the larger shares come first. Raise `ValueError` if `parts` is less than 1 or `total_cents` is negative.

## Objective

Split integer cents into parts that sum exactly, giving the leftover cents to the first shares.

## Input format

An integer number of cents and a number of parts.

## Output format

A list of `parts` integers summing to `total_cents`.

## Constraints

- The shares sum to total_cents exactly
- Shares differ by at most 1, larger first
- parts < 1 or total_cents < 0 raises ValueError

## Examples

```
split_cents(100, 3)  ->  [34, 33, 33]
split_cents(2, 5)    ->  [1, 1, 0, 0, 0]
```

## Hints

- `divmod(total_cents, parts)` gives the base share and the remainder.
- Check the two invariants as you build the list: the shares must add up to the total and differ by at most 1. That holds when every share gets the base amount and only the first `remainder` shares get one extra cent. Validate the arguments before computing anything.
- Give `base + 1` to the first `remainder` shares.

## Why it matters

Integer cents never drift. Allocating the remainder explicitly is how real systems split payments, fees and tax without losing or inventing a cent.

```task
{
  "id": "split-cents-fairly",
  "title": "Split an Amount into Cents",
  "type": "python",
  "instructions": "Write `def split_cents(total_cents: int, parts: int) -> list[int]` returning `parts` integers that add up to `total_cents` exactly and differ by at most 1. The first `total_cents % parts` shares get the extra cent, so the larger shares come first. Raise `ValueError` if `parts` is less than 1 or `total_cents` is negative.",
  "starter": "def split_cents(total_cents: int, parts: int) -> list:\n    raise NotImplementedError\n",
  "solution": "def split_cents(total_cents: int, parts: int) -> list:\n    if parts < 1 or total_cents < 0:\n        raise ValueError(\"parts must be at least 1 and total_cents must not be negative\")\n    base, extra = divmod(total_cents, parts)\n    return [base + 1 if i < extra else base for i in range(parts)]\n",
  "tests": "assert split_cents(100, 3) == [34, 33, 33]\nassert split_cents(10, 5) == [2, 2, 2, 2, 2]\nassert split_cents(7, 1) == [7]\n",
  "hidden": "assert split_cents(0, 3) == [0, 0, 0]\nassert split_cents(2, 5) == [1, 1, 0, 0, 0]\nassert split_cents(1, 1) == [1]\nassert split_cents(1000001, 4) == [250001, 250000, 250000, 250000]\nfor total in (0, 1, 99, 100, 101, 12345):\n    for parts in (1, 2, 3, 7, 10):\n        s = split_cents(total, parts)\n        assert len(s) == parts and sum(s) == total and max(s) - min(s) <= 1 and s == sorted(s, reverse=True)\nfor total, parts in ((10, 0), (10, -1), (-1, 3)):\n    try:\n        split_cents(total, parts)\n        raise AssertionError(\"expected ValueError\")\n    except ValueError:\n        pass\n",
  "explanation": "`divmod` gives the share every part gets and the number of cents left over. Giving one extra cent to each of the first shares distributes the remainder, so the total is exact and no share differs from another by more than one cent."
}
```
