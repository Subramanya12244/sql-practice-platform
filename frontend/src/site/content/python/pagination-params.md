---
id: PY-166
title: Pagination Parameters
slug: pagination-params
difficulty: Easy
category: fundamentals
skill: validation
description: Turn page and page_size into limit and offset with defaults, a keyword-only cap and input validation.
topic: python-functions
concepts: default arguments, keyword-only arguments, validation, clamping
time: O(1)
space: O(1)
minutes: 8
---

## Scenario

An API client pages through a large table. The caller passes a page number and page size, and the client must send a safe `limit` and `offset` to the server: no zero or negative pages, and never a page size above the server's cap.

## Problem

Write `def page_params(page: int = 1, page_size: int = 50, *, max_page_size: int = 200) -> dict` returning `{"limit": limit, "offset": offset}`. The `limit` is `page_size` capped at `max_page_size`, and the `offset` is `(page - 1) * limit`. Raise `ValueError` if `page` or `page_size` is less than 1. `max_page_size` must be passed by keyword only.

## Objective

Compute a capped limit and the matching offset, validate page and page_size, and make max_page_size keyword-only.

## Input format

A page number, a page size and an optional keyword-only cap.

## Output format

A dict with limit and offset.

## Constraints

- page and page_size default to 1 and 50
- limit never exceeds max_page_size
- max_page_size is keyword-only
- page or page_size < 1 raises ValueError

## Examples

```
page_params()                      ->  {"limit": 50, "offset": 0}
page_params(3, 500, max_page_size=100)  ->  {"limit": 100, "offset": 200}
```

## Hints

- A bare `*` in the signature makes every parameter after it keyword-only.
- Validate first, raising `ValueError` when either `page` or `page_size` is below 1. Then cap the page size at the maximum to get the limit, and compute the offset from that limit and the page number.
- Compute the offset from the capped limit, not from the requested page size.

## Why it matters

Defaults, keyword-only options and early validation make a function hard to misuse. Paging is also where off-by-one errors lose or repeat rows.

```task
{
  "id": "pagination-params",
  "title": "Pagination Parameters",
  "type": "python",
  "instructions": "Write `def page_params(page: int = 1, page_size: int = 50, *, max_page_size: int = 200) -> dict` returning `{\"limit\": limit, \"offset\": offset}`. The `limit` is `page_size` capped at `max_page_size`, and the `offset` is `(page - 1) * limit`. Raise `ValueError` if `page` or `page_size` is less than 1. `max_page_size` must be passed by keyword only.",
  "starter": "def page_params(page: int = 1, page_size: int = 50, *, max_page_size: int = 200) -> dict:\n    raise NotImplementedError\n",
  "solution": "def page_params(page: int = 1, page_size: int = 50, *, max_page_size: int = 200) -> dict:\n    if page < 1 or page_size < 1:\n        raise ValueError(\"page and page_size must be at least 1\")\n    limit = min(page_size, max_page_size)\n    return {\"limit\": limit, \"offset\": (page - 1) * limit}\n",
  "tests": "assert page_params() == {\"limit\": 50, \"offset\": 0}\nassert page_params(3, 20) == {\"limit\": 20, \"offset\": 40}\nassert page_params(3, 500, max_page_size=100) == {\"limit\": 100, \"offset\": 200}\n",
  "hidden": "assert page_params(1, 1) == {\"limit\": 1, \"offset\": 0}\nassert page_params(2, 200) == {\"limit\": 200, \"offset\": 200}\nassert page_params(2, 201) == {\"limit\": 200, \"offset\": 200}\nassert page_params(page=5) == {\"limit\": 50, \"offset\": 200}\nassert page_params(1, 10, max_page_size=5) == {\"limit\": 5, \"offset\": 0}\nfor args in ((0, 10), (-1, 10), (1, 0), (1, -5)):\n    try:\n        page_params(*args)\n        raise AssertionError(\"expected ValueError\")\n    except ValueError:\n        pass\ntry:\n    page_params(1, 10, 5)\n    raise AssertionError(\"max_page_size must be keyword-only\")\nexcept TypeError:\n    pass\n",
  "explanation": "The bare `*` forces `max_page_size` to be passed by name, so a stray third positional argument fails instead of silently changing the cap. Computing the offset from the capped limit keeps consecutive pages contiguous even when the requested size was reduced."
}
```
