---
id: PY-165
title: Merge Option Layers with kwargs
slug: merge-option-layers
difficulty: Medium
category: fundamentals
skill: parsing
description: Combine several option dictionaries and keyword overrides, where later values win and None means not set.
topic: python-functions
concepts: *args, **kwargs, argument order, dict merging
time: O(total keys)
space: O(keys)
minutes: 12
---

## Scenario

A job takes options from a default dictionary, a team file, an environment layer and a few keyword arguments on the command line. A layer that has no value for an option sends None, and that must never erase the value from a lower layer.

## Problem

Write `def merge_options(*layers: dict, **overrides) -> dict`. Start with an empty result, apply each dictionary in `layers` in the order given, then apply the keyword `overrides`; a later value replaces an earlier one for the same key. A value of `None` means "not set": it never replaces an earlier value and never adds a key, in a layer or in the overrides. Return a new dict and do not modify any input.

## Objective

Merge dict layers left to right, then keyword overrides, skipping None values, without changing the inputs.

## Input format

Any number of dicts, plus keyword arguments.

## Output format

A new merged dict.

## Constraints

- Later layers win, keyword overrides win over all layers
- None never replaces and never adds a key
- Inputs are not modified

## Examples

```
merge_options({"a": 1, "b": 2}, {"b": None, "c": 3}, a=9)  ->  {"a": 9, "b": 2, "c": 3}
```

## Hints

- `*layers` collects the positional dicts into a tuple, `**overrides` collects the keywords.
- For each layer, make a copy that leaves out the `None` entries and update the result with it; the keyword overrides are just one more layer at the end.
- `0`, `False` and `""` are real values: test `is not None`, not truthiness.

## Why it matters

Layered configuration (defaults, file, environment, command line) is how most pipelines are configured, and the subtle rules (what does None mean?) cause real production surprises.

```task
{
  "id": "merge-option-layers",
  "title": "Merge Option Layers with kwargs",
  "type": "python",
  "instructions": "Write `def merge_options(*layers: dict, **overrides) -> dict`. Start with an empty result, apply each dictionary in `layers` in the order given, then apply the keyword `overrides`; a later value replaces an earlier one for the same key. A value of `None` means \"not set\": it never replaces an earlier value and never adds a key, in a layer or in the overrides. Return a new dict and do not modify any input.",
  "starter": "def merge_options(*layers: dict, **overrides) -> dict:\n    raise NotImplementedError\n",
  "solution": "def merge_options(*layers: dict, **overrides) -> dict:\n    out = {}\n    for layer in (*layers, overrides):\n        out.update({k: v for k, v in layer.items() if v is not None})\n    return out\n",
  "tests": "assert merge_options({\"a\": 1, \"b\": 2}, {\"b\": None, \"c\": 3}, a=9) == {\"a\": 9, \"b\": 2, \"c\": 3}\nassert merge_options({\"x\": 1}, {\"x\": 2}) == {\"x\": 2}\nassert merge_options() == {}\n",
  "hidden": "assert merge_options({\"retries\": 3}, {\"retries\": 0}) == {\"retries\": 0}\nassert merge_options({\"flag\": True}, {\"flag\": False}) == {\"flag\": False}\nassert merge_options({\"name\": \"a\"}, {\"name\": \"\"}) == {\"name\": \"\"}\nassert merge_options({\"a\": None}) == {}\nassert merge_options({\"a\": 1}, a=None) == {\"a\": 1}\nassert merge_options(b=2, a=1) == {\"a\": 1, \"b\": 2}\nbase = {\"k\": 1, \"n\": None}\nover = {\"k\": 2}\nout = merge_options(base, over, z=5)\nassert base == {\"k\": 1, \"n\": None} and over == {\"k\": 2} and out == {\"k\": 2, \"z\": 5}\nassert out is not base and out is not over\nassert merge_options({\"a\": 1}, {}, {\"b\": 2}, {\"a\": 3}) == {\"a\": 3, \"b\": 2}\n",
  "explanation": "`*layers` receives the dictionaries in order and `**overrides` the keywords, so iterating over `(*layers, overrides)` applies the precedence from lowest to highest. Filtering with `is not None` keeps real values such as `0`, `False` and the empty string while skipping \"not set\"."
}
```
