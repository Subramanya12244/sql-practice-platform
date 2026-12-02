---
id: PY-169
title: A Money Value Object
slug: money-dataclass
difficulty: Medium
category: fundamentals
skill: validation
description: Build a frozen dataclass that stores money as integer cents, parses text exactly and refuses to mix currencies.
topic: python-oop
concepts: dataclass, frozen, classmethod, __add__, Decimal, integer cents
time: O(1)
space: O(1)
minutes: 15
---

## Scenario

Floats keep creeping into the pricing code. The team wants a small immutable `Money` type that stores integer cents, parses `"19.99"` exactly, adds only amounts of the same currency, and prints the way finance expects.

## Problem

Write a frozen dataclass `Money` with fields `cents: int` and `currency: str = "USD"`. Add the class method `from_str(text, currency="USD")` that parses text such as `"19.99"` or `"-0.05"` exactly with `Decimal` and returns a `Money`; raise `ValueError` for text that is not a finite number or that has more than two decimal places (no silent rounding). Adding two `Money` values with `+` returns a new `Money`, and raises `ValueError` if the currencies differ. `str(Money(1999))` is `"19.99 USD"`, and negative amounts print as `"-0.05 USD"`.

## Objective

Implement an immutable Money class: integer cents, exact parsing, same-currency addition and a fixed text format.

## Input format

Cents and a currency, or text to parse.

## Output format

Money values; str gives the formatted amount.

## Constraints

- The dataclass is frozen
- from_str rejects more than 2 decimals and non-numbers
- Adding different currencies raises ValueError
- Negative amounts print with a leading minus

## Examples

```
Money.from_str("19.99") + Money.from_str("0.01")  ->  Money(cents=2000, currency="USD")
str(Money(-5))                                       ->  "-0.05 USD"
```

## Hints

- `@dataclass(frozen=True)` makes instances immutable and hashable.
- Parse with `Decimal(text)`, multiply by 100, and check the result is a whole number.
- Format with `divmod(abs(cents), 100)` and add the sign yourself.

## Why it matters

A small value object removes a whole class of money bugs: the type decides how amounts are stored, parsed, added and printed, so call sites cannot get it wrong.

```task
{
  "id": "money-dataclass",
  "title": "A Money Value Object",
  "type": "python",
  "instructions": "Write a frozen dataclass `Money` with fields `cents: int` and `currency: str = \"USD\"`. Add the class method `from_str(text, currency=\"USD\")` that parses text such as `\"19.99\"` or `\"-0.05\"` exactly with `Decimal` and returns a `Money`; raise `ValueError` for text that is not a finite number or that has more than two decimal places (no silent rounding). Adding two `Money` values with `+` returns a new `Money`, and raises `ValueError` if the currencies differ. `str(Money(1999))` is `\"19.99 USD\"`, and negative amounts print as `\"-0.05 USD\"`.",
  "starter": "from dataclasses import dataclass\nfrom decimal import Decimal, InvalidOperation\n\n@dataclass(frozen=True)\nclass Money:\n    cents: int\n    currency: str = \"USD\"\n\n    @classmethod\n    def from_str(cls, text, currency=\"USD\"):\n        raise NotImplementedError\n\n    def __add__(self, other):\n        raise NotImplementedError\n\n    def __str__(self):\n        raise NotImplementedError\n",
  "solution": "from dataclasses import dataclass\nfrom decimal import Decimal, InvalidOperation\n\n@dataclass(frozen=True)\nclass Money:\n    cents: int\n    currency: str = \"USD\"\n\n    @classmethod\n    def from_str(cls, text, currency=\"USD\"):\n        try:\n            value = Decimal(text.strip())\n        except (InvalidOperation, AttributeError):\n            raise ValueError(f\"not an amount: {text!r}\")\n        if not value.is_finite():\n            raise ValueError(f\"not an amount: {text!r}\")\n        cents = value * 100\n        if cents != cents.to_integral_value():\n            raise ValueError(f\"more than two decimal places: {text!r}\")\n        return cls(int(cents), currency)\n\n    def __add__(self, other):\n        if not isinstance(other, Money):\n            return NotImplemented\n        if other.currency != self.currency:\n            raise ValueError(f\"cannot add {other.currency} to {self.currency}\")\n        return Money(self.cents + other.cents, self.currency)\n\n    def __str__(self):\n        whole, frac = divmod(abs(self.cents), 100)\n        sign = \"-\" if self.cents < 0 else \"\"\n        return f\"{sign}{whole}.{frac:02d} {self.currency}\"\n",
  "tests": "m = Money.from_str(\"19.99\") + Money.from_str(\"0.01\")\nassert m == Money(2000, \"USD\")\nassert str(Money(1999)) == \"19.99 USD\"\nassert str(Money(-5)) == \"-0.05 USD\"\n",
  "hidden": "assert Money.from_str(\"-0.05\") == Money(-5)\nassert Money.from_str(\" 7 \") == Money(700)\nassert Money.from_str(\"1.10\", \"EUR\") == Money(110, \"EUR\")\nassert Money.from_str(\"0.10\") + Money.from_str(\"0.20\") == Money(30)\nassert str(Money(0)) == \"0.00 USD\" and str(Money(100, \"EUR\")) == \"1.00 EUR\" and str(Money(123456)) == \"1234.56 USD\"\nassert sum([Money(1), Money(2), Money(3)], Money(0)) == Money(6)\nfor bad in (\"1.234\", \"abc\", \"\", \"NaN\", \"Infinity\", None):\n    try:\n        Money.from_str(bad)\n        raise AssertionError(f\"expected ValueError for {bad!r}\")\n    except ValueError:\n        pass\ntry:\n    Money(1, \"USD\") + Money(1, \"EUR\")\n    raise AssertionError(\"expected ValueError\")\nexcept ValueError:\n    pass\ntry:\n    Money(5).cents = 6\n    raise AssertionError(\"frozen dataclass must not allow assignment\")\nexcept AttributeError:\n    pass\nassert len({Money(1), Money(1), Money(2)}) == 2\n",
  "explanation": "Storing integer cents avoids float drift, and parsing through `Decimal` makes `\"19.99\"` exact. Multiplying by 100 and checking for a whole number rejects a third decimal instead of rounding it away. `frozen=True` makes instances immutable and hashable, and `__add__` refuses to mix currencies."
}
```
