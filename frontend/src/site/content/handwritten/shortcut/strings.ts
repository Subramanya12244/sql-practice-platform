import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/strings.json (/shortcuts#sc-strings). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:strings",
  "sourceHash": "5b2efa62ebda",
  "title": "Strings shortcuts, by hand",
  "summary": "Every Strings shortcut grouped by task: building and cleaning text, measuring and locating, slicing and splitting, and matching patterns, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "string-toolbox",
      "heading": "A toolbox of text functions",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "Strings in one line",
          "md": "Text functions take a string and return a string or a number, and they nest: the inner call runs first. **Positions start at 1**, not 0. The 9 shortcuts below are grouped by the job they do."
        },
        {
          "type": "callout",
          "tone": "tip",
          "title": "What kind of commands these are",
          "md": "All 9 shortcuts on this sheet are **SQL** (PostgreSQL syntax), run in a SQL client or the practice editor. None is a Git, terminal or editor command, and none depends on the operating system, so there are no Windows/macOS key differences to learn here. Quote text with single quotes: `'abc'`; a quote inside text is written twice, `''`."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Chaining text functions",
            "desc": "The raw text '  Gumbo Mix  ' goes through TRIM, then REPLACE of spaces by underscores, then LOWER, and ends as gumbo_mix.",
            "provenance": "real",
            "direction": "right",
            "nodes": [
              {
                "id": "raw",
                "label": "'  Gumbo Mix  '",
                "sub": "raw text",
                "tone": "warning"
              },
              {
                "id": "trim",
                "label": "TRIM(s)",
                "sub": "'Gumbo Mix'"
              },
              {
                "id": "rep",
                "label": "REPLACE(s, ' ', '_')",
                "sub": "'Gumbo_Mix'"
              },
              {
                "id": "low",
                "label": "LOWER(s)",
                "sub": "'gumbo_mix'",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "raw",
                "to": "trim"
              },
              {
                "from": "trim",
                "to": "rep"
              },
              {
                "from": "rep",
                "to": "low"
              }
            ],
            "caption": "The end value was run in PGlite (see Clean, pad and chain below)."
          }
        }
      ]
    },
    {
      "id": "build-clean",
      "heading": "Build and clean text",
      "kicker": "1",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "Join strings",
        "Clean text",
        "Change case",
        "Pad and convert"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "a || ' ' || b, CONCAT(a, ' ', b)",
          "caption": "**Join strings**: || returns NULL if any part is NULL; CONCAT treats NULL as empty. Use `||` for a quick join and `CONCAT` when any part may be NULL. In this Northwind seed `title_of_courtesy` is NULL for all 9 employees, so `formal` is just a space plus the last name. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Join strings: printed example",
            "lang": "sql",
            "code": "SELECT first_name || ' ' || last_name AS full_name, CONCAT(title_of_courtesy, ' ', last_name) AS formal FROM employees;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Full and formal names. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 9 rows (full_name, formal). First: (Nancy Davolio,  Davolio) (Andrew Fuller,  Fuller) (Janet Leverling,  Leverling) ..."
          }
        },
        {
          "type": "comparison",
          "title": "|| versus CONCAT",
          "rowHeader": "Form",
          "columns": [
            {
              "title": "All parts present"
            },
            {
              "title": "One part NULL",
              "tone": "warning"
            }
          ],
          "rows": [
            {
              "label": "a || ' ' || b",
              "cells": [
                "joined text",
                "NULL for the whole result"
              ],
              "verdict": "bad"
            },
            {
              "label": "CONCAT(a, ' ', b)",
              "cells": [
                "joined text",
                "NULL treated as empty"
              ],
              "verdict": "good"
            }
          ],
          "note": "Run below: 'Ann' || ' ' || NULL is NULL, CONCAT('Ann', ' ', NULL) is 'Ann '."
        },
        {
          "type": "example",
          "example": {
            "title": "|| versus CONCAT when a part is NULL",
            "lang": "sql",
            "code": "SELECT 'Ann' || ' ' || 'Lee' AS pipes,\n       CONCAT('Ann', ' ', 'Lee') AS concat_fn,\n       'Ann' || ' ' || NULL AS pipes_null,\n       CONCAT('Ann', ' ', NULL) AS concat_null;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "pipes",
                "concat_fn",
                "pipes_null",
                "concat_null"
              ],
              "rows": [
                [
                  "Ann Lee",
                  "Ann Lee",
                  null,
                  "Ann "
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "With every part present both spellings give `Ann Lee`."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "One NULL turns the whole `||` chain into NULL (the cell is empty)."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`CONCAT` treats the NULL as an empty string, so you keep `Ann ` (with the trailing space)."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "REPLACE(s, a, b), TRIM(s)",
          "caption": "**Clean text**: REPLACE swaps every occurrence; TRIM strips leading and trailing spaces. Use TRIM to clean user input and REPLACE to build slugs or remove characters. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Clean text: printed example",
            "lang": "sql",
            "code": "SELECT product_name, REPLACE(product_name, ' ', '_') AS slug, TRIM('  x  ') AS trimmed FROM products LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Product names with spaces replaced. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (product_name, slug, trimmed). First: (Chai, Chai, x) (Chang, Chang, x) (Aniseed Syrup, Aniseed_Syrup, x) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "UPPER(s), LOWER(s), INITCAP(s)",
          "caption": "**Change case**: INITCAP capitalises each word (PostgreSQL). Normalise case before comparing or grouping text. INITCAP is PostgreSQL-specific. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Change case: printed example",
            "lang": "sql",
            "code": "SELECT UPPER(company_name), LOWER(city) FROM customers LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Upper-case names and lower-case cities. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (upper, lower). First: (ALFREDS FUTTERKISTE, berlin) (ANA TRUJILLO EMPAREDADOS, méxico d.f.) (ANTONIO MORENO TAQUERÍA, méxico d.f.) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Case and length on a literal",
            "lang": "sql",
            "code": "SELECT UPPER('postgres') AS up,\n       LOWER('POSTGRES') AS low,\n       INITCAP('hello big world') AS init,\n       LENGTH('postgres') AS len,\n       CHAR_LENGTH('postgres') AS char_len;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "up",
                "low",
                "init",
                "len",
                "char_len"
              ],
              "rows": [
                [
                  "POSTGRES",
                  "postgres",
                  "Hello Big World",
                  "8",
                  "8"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  3
                ],
                "md": "`INITCAP` capitalises the first letter of each word (PostgreSQL)."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "`LENGTH` counts characters; `CHAR_LENGTH` is the standard name for the same thing."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "LPAD(s, n, '0'), col::text",
          "caption": "**Pad and convert**: Pads to a fixed width; ::text casts a number to string. Use it to build fixed-width codes such as `000042`. `order_id::text` is the PostgreSQL cast; LPAD needs text. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Pad and convert: printed example",
            "lang": "sql",
            "code": "SELECT order_id, LPAD(order_id::text, 6, '0') AS padded FROM orders LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Zero-padded order ids. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, padded). First: (10248, 010248) (10249, 010249) (10250, 010250) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Clean, pad and chain",
            "lang": "sql",
            "code": "SELECT REPLACE('Chef Anton''s Gumbo Mix', ' ', '_') AS slug,\n       TRIM('  x  ') AS trimmed,\n       LENGTH(TRIM('  x  ')) AS trimmed_len,\n       LPAD(42::text, 6, '0') AS padded,\n       LOWER(REPLACE(TRIM('  Gumbo Mix  '), ' ', '_')) AS pipeline;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "slug",
                "trimmed",
                "trimmed_len",
                "padded",
                "pipeline"
              ],
              "rows": [
                [
                  "Chef_Anton's_Gumbo_Mix",
                  "x",
                  "1",
                  "000042",
                  "gumbo_mix"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "`REPLACE(s, a, b)` swaps every occurrence of `a`; the doubled `''` is how a quote is written inside a string."
              },
              {
                "lines": [
                  2,
                  3
                ],
                "md": "`TRIM` strips leading and trailing spaces: 5 characters become 1."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`LPAD(x::text, 6, '0')` casts the number to text, then pads it on the left to width 6."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "Functions nest from the inside out: TRIM, then REPLACE, then LOWER."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "measure-locate",
      "heading": "Measure and locate",
      "kicker": "2",
      "tone": "advanced",
      "layout": "wide",
      "covers": [
        "String length",
        "Find a substring"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "LENGTH(s)",
          "caption": "**String length**: Counts characters (CHAR_LENGTH is the standard name). Use it to find truncated, too-long or empty values. It counts characters, not bytes. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "String length: printed example",
            "lang": "sql",
            "code": "SELECT product_name, LENGTH(product_name) AS len FROM products ORDER BY len DESC LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 5 longest product names. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (product_name, len). First: (Louisiana Fiery Hot Pepper Sauce, 32) (Uncle Bob's Organic Dried Pears, 31) (Jack's New England Clam Chowder, 31) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "POSITION('x' IN s), STRPOS(s, 'x')",
          "caption": "**Find a substring**: Returns 1-based position, 0 when absent. Use it to find where to cut: the first space, an `@`, a dash. 0 means not found; `STRPOS(s, 'x')` is the same lookup with the arguments reversed. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Find a substring: printed example",
            "lang": "sql",
            "code": "SELECT contact_name, POSITION(' ' IN contact_name) AS space_at FROM customers LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Position of the first space. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (contact_name, space_at). First: (Maria Anders, 6) (Ana Trujillo, 4) (Antonio Moreno, 8) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        }
      ]
    },
    {
      "id": "slice-split",
      "heading": "Slice and split",
      "kicker": "3",
      "tone": "result",
      "layout": "wide",
      "covers": [
        "Part of a string",
        "Split on a delimiter"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SUBSTRING(s FROM start FOR len), LEFT(s, n)",
          "caption": "**Part of a string**: Positions start at 1. Use `LEFT` for a prefix and `SUBSTRING(... FROM ... FOR ...)` for a middle part. Positions start at 1. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Part of a string: printed example",
            "lang": "sql",
            "code": "SELECT company_name, LEFT(company_name, 3) AS code, SUBSTRING(company_name FROM 2 FOR 4) AS mid FROM customers LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Name prefixes and middle parts. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (company_name, code, mid). First: (Alfreds Futterkiste, Alf, lfre) (Ana Trujillo Emparedados, Ana, na T) (Antonio Moreno Taquería, Ant, nton) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SPLIT_PART(s, ' ', n)",
          "caption": "**Split on a delimiter**: Returns the nth piece, or '' when missing (PostgreSQL). Use it to take one word or field out of a delimited string, such as first and last name. A missing piece gives an empty string. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Split on a delimiter: printed example",
            "lang": "sql",
            "code": "SELECT contact_name, SPLIT_PART(contact_name, ' ', 1) AS first, SPLIT_PART(contact_name, ' ', 2) AS last FROM customers LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Contact names split into first and last. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (contact_name, first, last). First: (Maria Anders, Maria, Anders) (Ana Trujillo, Ana, Trujillo) (Antonio Moreno, Antonio, Moreno) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "contact_name"
              ],
              "rows": [
                [
                  "Maria Anders"
                ],
                [
                  "Ana Trujillo"
                ],
                [
                  "Antonio Moreno"
                ]
              ]
            }
          ],
          "op": "SPLIT_PART(contact_name, ' ', 1) AS first, SPLIT_PART(contact_name, ' ', 2) AS last",
          "opLang": "sql",
          "output": {
            "type": "table",
            "columns": [
              "first",
              "last"
            ],
            "rows": [
              [
                "Maria",
                "Anders"
              ],
              [
                "Ana",
                "Trujillo"
              ],
              [
                "Antonio",
                "Moreno"
              ]
            ]
          },
          "caption": "The first three rows of the printed query, as run in PGlite on the Northwind seed."
        },
        {
          "type": "example",
          "example": {
            "title": "Slice, split and find in 'PostgreSQL' and 'Maria Anders'",
            "lang": "sql",
            "code": "SELECT LEFT('PostgreSQL', 4) AS left4,\n       SUBSTRING('PostgreSQL' FROM 5 FOR 3) AS mid,\n       SPLIT_PART('Maria Anders', ' ', 1) AS first_word,\n       SPLIT_PART('Maria Anders', ' ', 3) AS missing_piece,\n       POSITION(' ' IN 'Maria Anders') AS space_at,\n       POSITION('z' IN 'Maria Anders') AS absent;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "left4",
                "mid",
                "first_word",
                "missing_piece",
                "space_at",
                "absent"
              ],
              "rows": [
                [
                  "Post",
                  "gre",
                  "Maria",
                  "",
                  "6",
                  "0"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "`LEFT(s, 4)` is the first 4 characters. Positions start at 1, so `FROM 5 FOR 3` takes characters 5 to 7: `gre`."
              },
              {
                "lines": [
                  3,
                  4
                ],
                "md": "`SPLIT_PART(s, ' ', n)` returns the nth piece; there is no 3rd piece, so you get an empty string, not an error."
              },
              {
                "lines": [
                  5,
                  6
                ],
                "md": "`POSITION` returns the 1-based position of the first match (6), or 0 when the text is absent."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "pattern-match",
      "heading": "Match a pattern",
      "kicker": "4",
      "tone": "warning",
      "layout": "wide",
      "covers": [
        "Regular expression"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "s ~ 'pattern', s ~* 'pattern'",
          "caption": "**Regular expression**: ~ is case-sensitive, ~* case-insensitive (PostgreSQL). Use it to validate formats: digits only, a prefix, an email shape. PostgreSQL-specific; `^` anchors the start and `$` the end. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Regular expression: printed example",
            "lang": "sql",
            "code": "SELECT postal_code FROM customers WHERE postal_code ~ '^[0-9]+$' LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Numeric-only postal codes. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (postal_code). First: (12209) (05021) (05023) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "~ versus ~*",
            "lang": "sql",
            "setup": "CREATE TABLE codes (postal text);\nINSERT INTO codes VALUES ('12209'), ('05021'), ('1234x'), ('SW1A');",
            "code": "SELECT postal,\n       postal ~ '^[0-9]+$' AS digits_only,\n       postal ~ '^sw' AS sw_exact,\n       postal ~* '^sw' AS sw_any_case\nFROM codes\nORDER BY postal;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "postal",
                "digits_only",
                "sw_exact",
                "sw_any_case"
              ],
              "rows": [
                [
                  "05021",
                  "true",
                  "false",
                  "false"
                ],
                [
                  "12209",
                  "true",
                  "false",
                  "false"
                ],
                [
                  "1234x",
                  "false",
                  "false",
                  "false"
                ],
                [
                  "SW1A",
                  "false",
                  "false",
                  "true"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`^[0-9]+$` means digits from start to end: `1234x` fails because of the `x`."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`~` is case-sensitive, so `'^sw'` does not match `SW1A`."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`~*` ignores case, so it does."
              }
            ]
          }
        }
      ]
    }
  ],
  "takeaways": [
    "`||` returns NULL if any part is NULL; `CONCAT` treats NULL as empty.",
    "`UPPER`, `LOWER`, `INITCAP` change case; `LENGTH` counts characters.",
    "Positions start at 1: `LEFT(s, n)`, `SUBSTRING(s FROM start FOR len)`.",
    "`SPLIT_PART(s, ' ', n)` returns the nth piece, or an empty string when it is missing.",
    "`POSITION('x' IN s)` returns 0 when the text is absent; `REPLACE` and `TRIM` clean text.",
    "`~` is a case-sensitive regex match, `~*` is case-insensitive; `LPAD(x::text, n, '0')` pads numbers."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HC",
    "notes": [
      "Content: passed. Printed examples re-run on Northwind match (formal = ' Davolio' because title_of_courtesy is NULL, already in SOURCE_ISSUES; length 32/31/31; Alf/lfre; Maria/Anders; space_at 6/4/8; 12209/05021/05023; 010248). Observation only: the length top 5 has three names tied at 31, so their order can differ.",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 8 pages, every heading present, nothing outside the page, no overlaps, no blank pages."
    ]
  }
});
