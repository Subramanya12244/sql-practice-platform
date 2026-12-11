# A. Content audit and gap analysis: Visual Knowledge Library

Agent A, stage 1 (read-only). Worktree `sql-practice-platform-library`, branch `feature/knowledge-library` (base `main` 2df7715). Audited 2026-12-10.
All counts come from the repo: `find`/`wc`/`grep`, a Node scan of front matter and links (`content/**`), `listNotes()` from the Visual Notes registry run under vite-node, and `src/test/contentRegistry.test.ts` (12/12 pass, so `content/registry.json` is current).
Paths are relative to `frontend/src/site/` unless they start with `frontend/` or `docs/`.

**Depth key.** **F**: full theory in a dedicated note or lesson of 500+ words that covers what, why, syntax, examples and mistakes. **FD**: full theory, but only as a Daily Learning lesson (`content/daily/days/<id>.md`, 1,744 to 3,646 words, course-paced, sections Objectives / Understand / Syntax / Examples / Review). **P**: partial, a section inside a broader note. **M**: mention only, one paragraph or less, or an interview question. **N**: none.

## 1. Content source inventory

| # | Source | Path | Route(s) | Loader / registry | Format | Count | Metadata | Library kind | Theory or exercise |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Theory notes | `content/notes/<cat>/<slug>.md`, 15 folders | `/notes`, `/notes/:slug`, `/learn/topic/:slug` | `lib/learning.ts` (`loadAllNotes`, `NOTE_CATEGORIES`) | md + front matter | **167**: 65 SQL, 102 track (python 21, etl 15, spark 15, airflow 14, cloud 13, warehousing 13, dbt 11) | slug, title, category, difficulty (Beginner 61, Intermediate 80, Advanced 23, Expert 3), description, prerequisites, related, questions, patterns, guides, projects, minutes, version. **No tags or summary field.** Every note has `## Interview questions` and `## Quick revision` (167/167). | Concept Notes (canonical). `## Quick revision` doubles as Revision Notes. | Theory |
| 2 | Concept guides | `content/concepts/*.md` | `/concepts`, `/concepts/:slug` | `lib/content.ts` (`guideSlugs`, `loadGuide`) | md + front matter | **33** (832 to 1,650 words) | slug, title, description, keywords (SEO), questions (CSV), related. **No difficulty, category or subject.** | Concept Notes (secondary, SEO articles). 2 are Revision Notes (see §3). | Theory, problem-oriented |
| 3 | SQL course lessons | `content/lessons/NN-*.md` | `/learn`, `/learn/:slug` | `lib/content.ts` (`loadAllLessons`) | md + front matter + exercise segments | **18** (282 to 418 words of prose), 61 graded exercises | slug, title, order, level, description, related (question slugs) | Concept Notes (short, interactive) | Theory + exercises |
| 4 | Daily Learning | `content/daily/days/{d,a,e}NNN.{md,json}`, `content/daily/curriculum.json` | `/daily`, `/daily/day/:n`, `/daily/:path/day/:n` | `lib/daily.ts` (`CURRICULUM`) | md (no front matter) + json extras | **270** lessons (90 common d001-d090, 90 analyst a091-a180, 90 engineer e091-e180), 29 phases | id, day, title, phase, path, kind, minutes, topics[], prerequisites[] in curriculum.json | Concept Notes (lesson form); daily review blocks are Revision | Theory + exercises |
| 5 | Patterns | `content/patterns/*.md` | `/patterns`, `/patterns/:slug` | `lib/learning.ts` (`loadAllPatterns`) | md + front matter | **22** | slug, title, category (9 groups), difficulty, description, questions, notes, guides | Concept Notes (technique). Not exercise-specific. | Theory (technique) |
| 6 | Mind maps | `content/mindmaps/*.json` | `/mindmaps`, `/mindmaps/:slug` | `lib/learning.ts` (`loadMap`) | JSON tree | **17** (10 SQL, 7 track), 23 to 40 nodes each | slug, title, description; node: id, label, detail, note, pattern, questions, prereq. **497 node→note refs, all resolve.** | Mind Maps | Structure |
| 7 | Visual Notes: subject maps | `lib/vnotes/subjects/` (+ `subject-meta.json`) | `/visual-notes/subject/:key` | `lib/vnotes/registry.ts` → `providers/subjects.ts` | TS builders + JSON meta | **5** (sql, python, pandas, numpy, data-engineering), 6 sections each | id `subject:<key>`, kind, subject, title, summary, difficulty?, topic, tags, sectionCount, status | Visual Notes + Mind Maps | Summary built from problems |
| 8 | Visual Notes: datasets | `content/vnotes/datasets/*.ts`, `generated/dataset-meta.json`, `generated/lab.json` | `/visual-notes/dataset/:key` | `providers/datasets.ts` | TS + JSON | **13**: 6 practice databases (northwind, hr, sales, ecommerce, banking, inventory) + 7 lab (`lab-*`). The brief's figure of 6 is low: 7 lab notes come from `LAB_META`. | as above + datasetId | Dataset Notes (+ Visual Notes) | Reference |
| 9 | Visual Notes: problems | `content/vnotes/problems/{sql,py}-meta.json` (+ traces, overrides) | `/visual-notes/{sql,python}/:key` | `providers/sql.ts`, `providers/python.ts` | JSON meta + TS builders | **320** (150 SQL, 170 Python) | id `sql:qNN-…` or `python:<slug>`, difficulty Easy/Medium/Hard, topic, tags, datasetId | Problem Notes (+ Visual Notes) | Exercise-specific |
| 10 | Visual Notes total | — | `/visual-notes` | registry | — | **338** = 13 + 5 + 320 (`registry.json` `visualNotes`) | — | — | — |
| 11 | SQL questions | `frontend/public/data/index.json`, `q/*.json` (150) | `/questions/:slug`, `/topics/:slug` (16) | `lib/data.ts` (`loadIndex`, `loadTopics`) | JSON | **150**, 16 topics | number, slug, title, topic, topicLabel, difficulty (Easy 50 / Medium 60 / Hard 40), concepts, takeaway, watchOutFor… | Problem Notes (via vnote and question page) | Exercise |
| 12 | Python exercises | `content/python/*.md` | `/practice/python/:slug` | `lib/pyExercises.ts` | md + front matter | **170** (PY-001…, ids unique) | id, slug, title, difficulty (58/71/41), category (6), skill, topic (= a note slug, all 170 resolve), concepts, time, space, minutes | Problem Notes | Exercise |
| 13 | Shortcuts | `content/shortcuts/*.json` (13), `comparisons.md`, `interview-revision.md` | `/shortcuts`, `/shortcuts/comparisons`, `/shortcuts/interview-revision` | `lib/learning.ts` | JSON items + md | 13 categories, **113 items**, 2 pages | item: id, operation, syntax, explanation, example, expected, notes | Revision Notes | Revision |
| 14 | Cheat sheet | `content/cheatsheet.md` | `/cheatsheet` | `lib/content.ts` | md | 1 (1,129 words) | title, description, keywords | Revision Notes | Revision |
| 15 | Flashcards | derived, 1 per SQL question | `/flashcards` | progress `cards` | derived | 150 | question number | Revision Notes | Revision |
| 16 | Study-note PDFs | generated per solved exercise (`lib/notes/*`) | `/study-notes` | `lib/notes/library.ts`, `pdf.ts` | generated | per learner | — | Problem Notes / Revision (personal) | Exercise |
| 17 | Learn hub topics | derived | `/learn/topic/:slug` | `lib/learnTopics.ts` | TS join | **178** = 167 notes + 11 analytics phases (`ANALYTICS_MODULES`) | id (note slug or phase id), kind note/module, subject (4), category, level, minutes, resources | Index over kinds 1-9 | — |
| 18 | Interactive visual pages | `pages/VisualPages.tsx`, `components/visual/*` | `/visual` + 13 tools (python, data, api, etl, charts, tree, graph, excel, linux, git, stats, business, interview) | `lib/learnTopics.ts` links 13 notes to tools | TSX | 13 tools | none (no content records) | Visual Notes ("try it" links) | Interactive |
| 19 | Projects | `content/projects/*.md` | `/projects-lab/:slug` | `lib/projects.ts` | md | 18 (6 capstones), 134 tasks | slug, title, level, technologies, … | Problem Notes (project) | Exercise |
| 20 | Scenarios, sets, lab | `content/scenarios` (16), `sets` (4), `cases` (14), `debug` (30 + `scenarios.json`), `datasets` (7) | `/scenarios/:slug`, `/interview/:slug`, `/lab/cases/:id`, `/lab/debug/:id`, `/datasets/:slug` | `lib/scenarios.ts`, `lib/content.ts`, `lib/lab/*` | md / JSON | as listed | slug, difficulty, dataset… | Problem Notes; `/datasets/:slug` → Dataset Notes | Exercise / reference |

The library does not use `content/workspace` (12 enrichment JSON), `content/lab/` (1), or `tracks.json` / `registry.json`.

## 2. Coverage matrix against the owner's target topics

The "New?" column says whether a new concept note is needed: **Y** (new note), **n** (reuse existing), **opt** (optional, lower value). Paths use short forms: `n/` means `content/notes/`, `c/` means `content/concepts/`, `L` means a lesson, `d/a/e###` means a Daily lesson.

### SQL (65 notes, 33 guides, 18 lessons, d031-d060)
| Topic | Existing items | Depth | New? |
|---|---|---|---|
| Fundamentals | n/fundamentals/intro-to-sql; L01; d031; maps sql-roadmap, postgresql-fundamentals | F | n |
| SELECT / filtering | n/fundamentals/{select,where,comparison-operators,logical-operators,distinct}; L02; d032-d033 | F | n |
| Sorting / pagination | n/fundamentals/{order-by,limit-offset} (keyset included); L03; d034 | F | n |
| Aggregates | n/aggregations/{count,sum,avg,min-max,…} (9); c/aggregate-functions, count-star-vs-count-column; L05; d036 | F | n |
| GROUP BY / HAVING | n/aggregations/{group-by,having}; c/group-by-having; L06; d037 | F | n |
| Joins | n/joins/* (9); c/{inner,left,right,full-outer,self,cross}-join; L07; d040-d042; map joins | F | n |
| Subqueries | n/subqueries/{scalar-subqueries,in-not-in,exists-not-exists}; c/exists-vs-in; L08; d043, d048 | F | n |
| Correlated subqueries | n/subqueries/correlated-subqueries; c/correlated-subquery | F | n |
| CTEs | n/ctes/{cte,multiple-ctes,cte-vs-subquery}; c/cte; L09; d046 | F | n |
| Recursive CTEs | n/ctes/recursive-cte; d054; pattern hierarchical-queries | F | n |
| Window functions | n/window-functions/* (13); c/window-functions, rank-vs-dense-rank-vs-row-number, lag-and-lead, running-total; L14; d049-d053 | F | n |
| Set operations | n/set-operators/* (4); c/union-vs-union-all, intersect-except; L10; d047 | F | n |
| CASE | n/fundamentals/case; n/aggregations/conditional-aggregation; L11; d038 | F | n |
| NULL handling | n/fundamentals/null-handling; c/null-handling-coalesce; L04; d035 | F | n |
| Constraints | n/advanced-sql/constraints; L16; d045 | F | n |
| Primary / foreign keys | n/advanced-sql/primary-foreign-keys | F | n |
| Indexes | n/advanced-sql/indexes; L17; d057; map indexing-optimization | F | n |
| Views / materialized views | n/advanced-sql/views (16 MV mentions, REFRESH); e150 | F | n |
| Transactions | n/advanced-sql/transactions (1,242 words); L18; d060 | F | n |
| ACID | n/advanced-sql/transactions (definition section + interview Q); L18 | F (inside transactions) | n: library entry anchors to transactions |
| Normalization | n/advanced-sql/normalization (1,178 words); n/advanced-sql/database-design; e143 | F | n |
| Query optimization | n/advanced-sql/query-optimization; d059; shortcuts optimization | F | n |
| Execution plans | n/advanced-sql/query-optimization (16 EXPLAIN mentions) **P**; d058 **FD**; L17 P | FD | n (canonical d058) |
| Locks / concurrency | n/advanced-sql/transactions: isolation levels, MVCC, FOR UPDATE / SKIP LOCKED, lost update. No lock modes, deadlock detection, advisory locks or lock monitoring. | P | **Y** |
| Stored procedures / functions | Only a trigger function inside n/etl/etl-change-data-capture and e127. No CREATE FUNCTION/PROCEDURE or PL/pgSQL teaching. | M | **Y** |

### Python (21 notes, d001-d030, d061-d062)
| Topic | Existing items | Depth | New? |
|---|---|---|---|
| Fundamentals | n/python/python-fundamentals; d001 | F | n |
| Variables / types | n/python/python-variables-data-types; d002 | F | n |
| Operators | d003 (arithmetic, precedence, floor division); python-fundamentals P | FD | n |
| Strings | d004, d005; python-fundamentals P | FD | n |
| list / tuple / set / dict | n/python/python-collections; d008-d010 | F | n |
| Conditions / loops | n/python/{python-conditionals,python-loops}; d007, d011-d013 | F | n |
| Functions | n/python/python-functions; d014 | F | n |
| Scope | d016; python-functions (LEGB section) P | FD | n |
| Lambda / comprehensions | n/python/{python-lambdas,python-comprehensions}; d017-d018 | F | n |
| Modules / packages | n/python/python-modules-packages; d022 | F | n |
| Exceptions | n/python/python-exceptions; d021 | F | n |
| File handling | n/python/{python-file-handling,python-csv-json}; d019-d020 | F | n |
| OOP | n/python/python-oop (993 words); d024 | F | n |
| Classes / inheritance | python-oop (inheritance, super(), composition) + d025 | F/FD | n |
| Polymorphism / encapsulation | python-oop has one "Inheritance and polymorphism" example. Encapsulation: 0 hits. No ABCs, name mangling or duck-typing section. | M | **Y** |
| Iterators / generators | d026 (protocol, yield, itertools); python-comprehensions and python-loops P | FD | n |
| Decorators | d027; python-functions (interview Q) M | FD | n |
| Context managers | d027 (with, contextlib); python-file-handling, python-exceptions P | FD | n |
| Type hints | python-functions, python-fundamentals, python-variables-data-types: mentions only; no typing or mypy | M | **Y** |
| Virtual environments | n/python/python-virtual-environments; d022 | F | n |
| Package management | python-virtual-environments (requirements.txt ×12) + python-modules-packages (pyproject); d022, e156 | F | n |
| Testing / debugging | Testing: d061, d062, e138 **FD**. Debugging (pdb, breakpoint, traceback reading): **N** | FD / N | **Y** (debugging) |
| Memory management | N (d084 is pandas memory only; no refcount, GC or copy/deepcopy) | N | **Y** |
| Async | N (asyncio: 1 incidental hit in airflow-sensors) | N | **Y** |

### APIs / HTTP (no note category: n/python/python-api-integration only, plus the engineer-path Daily phase `rest-api` e101-e113, analyst a163-a164, and the `/visual/api` tool)
| Topic | Existing items | Depth | New? |
|---|---|---|---|
| Client-server | e101 (topic "clients and servers") | P | **Y** |
| HTTP fundamentals | e101-e102 spread; no HTTP message anatomy, versions or HTTPS/TLS model | P | **Y** |
| Request/response lifecycle | 1 mention (e101); `/visual/api` animates it | M | **Y** |
| REST | e101 | FD | n |
| Methods | e102 | FD | n |
| Status codes | e102 (429 detail in e107) | FD | n |
| Headers | e102 lists headers; usage spread across e103-e107 | P | **Y** |
| Query params | e103 (`params=`, 17 hits) | P | **Y** (with path params) |
| Path params | 0 hits | N | **Y** |
| Request bodies | e102 (`json=`, 8 hits); no form or multipart | P | **Y** |
| JSON | e104; n/python/python-csv-json | FD/F | n |
| Authentication, API keys, bearer tokens | e105 (+ a163 analyst duplicate) | FD | n |
| OAuth 2.0 | e105 "OAuth overview" (5 mentions); no flows, scopes or refresh | M | **Y** |
| Pagination | e106; python-api-integration P; n/etl/etl-extraction (keyset) | FD | n |
| Filtering / sorting | N | N | **Y** |
| Rate limiting | e107 | FD | n |
| Retries / timeouts | e107, e103; n/etl/etl-retries F | FD/F | n |
| Error handling | e108; n/etl/etl-error-handling F | FD | n |
| Idempotency | e102 (method idempotency), e107 (Idempotency-Key ×3); n/etl/etl-idempotency F for pipelines, not APIs | P | **Y** |
| Webhooks | 1 mention (e139) | N | **Y** |
| Versioning | 1 mention | M | **Y** |
| OpenAPI / Swagger | 0 hits | N | **Y** |
| Python requests | e103; n/python/python-api-integration | FD/F | n |
| API integration projects | projects/rest-api-to-postgres; e113; a164 | F (project) | n |

### Data Engineering (etl 15, warehousing 13, spark 15, airflow 14, dbt 11, cloud 13 notes; Daily e091-e168)
| Topic | Existing items | Depth | New? |
|---|---|---|---|
| Fundamentals (what DE is, data lifecycle, roles) | 0 hits | N | **Y** |
| ETL vs ELT | n/etl/{etl-architecture,elt-architecture}; e120 | F | n |
| Batch | n/etl/etl-batch-processing; e123 | F | n |
| Streaming | n/etl/etl-streaming-fundamentals | F | n |
| Pipelines | n/python/python-etl-pipelines; etl-architecture | F | n |
| Ingestion | n/etl/{etl-extraction,etl-loading,etl-full-load}; e091-e100 | F | n |
| Transformation | n/etl/etl-transformation; e121 | F | n |
| Validation | n/etl/etl-data-validation; e133-e136 | F | n |
| Data quality | e132 (dimensions) to e141 **FD**; etl-data-validation P; `/data-quality` tool | FD | n |
| Data lakes | n/cloud/cloud-data-lakes | F | n |
| Warehouses | n/warehousing/dwh-architecture; n/cloud/cloud-data-warehouses | F | n |
| Lakehouse | cloud-data-lakes (lakehouse, Delta/Iceberg/Hudi, medallion); dwh-architecture | P (substantial) | opt |
| Dimensional modelling | n/warehousing/dwh-data-modelling; e144 | F | n |
| Star / snowflake | n/warehousing/{dwh-star-schema,dwh-snowflake-schema}; e145 | F | n |
| Fact / dimension | n/warehousing/{dwh-fact-tables,dwh-dimension-tables,dwh-surrogate-keys,dwh-natural-keys} | F | n |
| SCD | n/warehousing/dwh-slowly-changing-dimensions; n/dbt/dbt-snapshots; e146 | F | n |
| Spark | n/spark/* (15); e163-e168; map spark-track | F | n |
| Kafka | etl-streaming-fundamentals and etl-change-data-capture name it only | M | **Y** |
| Airflow | n/airflow/* (14); e157-e162 | F | n |
| Orchestration | n/cloud/cloud-orchestration + airflow-*; `/dag-simulator` | F | n |
| Distributed computing | n/spark/spark-distributed-computing (Spark-centric; no replication, sharding or CAP) | P | opt |
| Partitioning | n/warehousing/dwh-partitioning; n/spark/spark-partitioning; e149 | F | n |
| Lineage | mentions in dbt-documentation and spark notes | M | **Y** |
| Monitoring / observability | n/etl/etl-pipeline-monitoring, n/airflow/airflow-monitoring, n/cloud/cloud-monitoring are F; "data observability" as a discipline is M | P | **Y** |
| Governance | mentions in cloud-* notes | M | **Y** |
| Incremental loading | n/etl/etl-incremental-load; n/dbt/dbt-incremental-models; e125 | F | n |
| CDC | n/etl/etl-change-data-capture (1,232 words); e127 | F | n |

### Pandas / NumPy (notes python-pandas 817 words and python-numpy 766 words are one overview each; Daily d063-d067 and d068-d085 cover every subtopic; 12 pandas + 4 NumPy exercises; vnote subject maps pandas and numpy; `/visual/data`)
| Topic | Existing | Depth | New? |
|---|---|---|---|
| Series / DataFrames | d068; python-pandas P | FD | n |
| Indexing / selection | d071 | FD | n |
| Filtering | d072 | FD | n |
| Missing values | d074 | FD | n |
| GroupBy | d079, d080 | FD | n |
| Merge / join | d081; c/sql-vs-pandas | FD | n |
| Reshaping | d082 | FD | n |
| Aggregation | d080, d066 | FD | n |
| Vectorization | d078, d065 | FD | n |
| NumPy arrays | d063; python-numpy P | FD | n |
| Broadcasting | d065; python-numpy (interview Q) | FD | n |
| Indexing / slicing | d064 | FD | n |
| Math ops | d065, d066 | FD | n |
| Performance | d084, d078 | FD | n |

Verdict: no Pandas/NumPy theory gap. Reuse the Daily lessons as canonical. Writing reference notes here would duplicate 23 lessons of 1,744 to 2,500 words each.

### Developer Tools / Backend
| Topic | Existing | Depth | New? |
|---|---|---|---|
| Git / GitHub | d030 (commits, branches, merge, PRs); e140 (PR workflow, CI); `/visual/git` | FD | n |
| Linux | d029; e154; `/visual/linux` | FD | n |
| Shell | d029; e153 (scripts, exit codes, cron) | FD | n |
| Docker | e155 (images, containers, volumes, ports, Compose). **Dockerfile: 0 hits**; no build, layers or registries. | P | **Y** |
| PostgreSQL | As a SQL dialect: F (65 SQL notes, map postgresql-fundamentals, shortcuts postgresql). As a server (psql, roles, databases/schemas, config, VACUUM, backup): N | F / N | **Y** (server basics) |
| DB connections | n/python/python-database-connectivity; e091; e114 | F | n |
| Env vars | e122 (config files, env vars, secrets) FD; python-etl-pipelines P | FD | n |
| FastAPI | 0 hits | N | **Y** |
| Backend architecture | 0 hits | N | **Y** |
| Testing | d061, d062, e138 (unit tests with pytest). Integration and API testing strategy: N | FD / N | **Y** (testing strategy) |
| Deployment | n/dbt/dbt-deployment (dbt only); e156 (packaging) | P | **Y** |
| Cloud fundamentals | n/cloud/* (13, vendor overviews, compute, IAM, networking); no vendor-neutral intro (IaaS/PaaS/SaaS appears only in cloud-security) | P | **Y** |

## 3. Duplicates and overlaps

The rule for every library entry:
1. The canonical item is a `content/notes` note when one exists. Notes carry read status (`progress.read[slug]`), the Learn topic id, 497 mind-map refs, the questions, patterns and guides fields, and 167 interview / quick-revision sections.
2. Where no note exists, the canonical item is the Daily lesson (FD rows above).
3. Everything else is linked as "also see".

| Concept | Places it appears | Canonical | Also see |
|---|---|---|---|
| Window functions | c/window-functions; n/window-functions/* (13); L14; d049-d053; map window-functions; shortcuts window-functions.json; vnote subject:sql section; /topics/window-functions | n/window-functions/over (entry) plus the 12 sibling notes | guide, L14, d049, map, shortcuts, vnote, topic page |
| Ranking | c/rank-vs-dense-rank-vs-row-number; n/{rank,dense-rank,row-number}; d050 | the 3 notes | guide (comparison) |
| LAG / LEAD | c/lag-and-lead; n/{lag,lead}; d051 | n/lag, n/lead | guide |
| Running total | c/running-total; n/running-totals; pattern running-total; d052 | n/running-totals | pattern (technique), guide |
| Top N per group | c/top-n-per-group; pattern top-n-per-group; n/ranking-within-groups | pattern | note, guide |
| Joins (6 types) | c/{inner,left,right,full-outer,self,cross}-join; n/joins/*; L07; d040-d042; map joins; shortcuts joins.json; /topics/*-join | n/joins/* | guides, lesson, Daily, map |
| Anti-join | patterns {anti-join, customers-without-orders, unmatched-records, missing-records}; n/{exists-not-exists,in-not-in}; c/exists-vs-in; d048 | pattern anti-join | 3 near-identical patterns become "variants" |
| Duplicates | c/find-duplicates; patterns {find-duplicates, remove-duplicates}; d055 | pattern find-duplicates | guide, remove-duplicates |
| Nth / second highest | c/{nth-highest-value, second-highest-value}; patterns {nth-highest, second-highest} | pattern nth-highest | the other 3 |
| Gaps and islands, YoY growth | each in c/ and in patterns/ | pattern | guide |
| Pivot / conditional aggregation | c/{conditional-aggregation-pivot, pivot-rows-to-columns}; n/{conditional-aggregation, count-case-when, filter-clause}; patterns {conditional-aggregation, pivot-report} | n/conditional-aggregation | 2 guides, 2 patterns |
| CTE / recursive | c/cte; n/ctes/*; L09; d046, d054; map subqueries-ctes | n/cte, n/recursive-cte | guide, L09, Daily |
| GROUP BY / HAVING | c/group-by-having; n/{group-by,having}; L06; d037; /topics/group-by-having | n/group-by | guide, lesson |
| NULLs | c/null-handling-coalesce; n/null-handling; L04; d035; shortcuts nulls.json | n/null-handling | guide, L04, shortcuts |
| Set operators | c/{union-vs-union-all, intersect-except}; n/set-operators/*; L10; d047; map set-operators | notes | guides |
| Execution order | c/sql-order-of-execution; map execution-order | guide (no note exists) | map |
| Dates | c/date-functions-postgresql; n/date-time-functions; L13; d039; shortcuts dates.json | n/date-time-functions | guide, shortcuts |
| Transactions / indexes / optimization | n/advanced-sql/*; L16-L18; d057-d060; map indexing-optimization | notes | lessons, Daily, map |
| Pandas / NumPy | n/python/{python-pandas, python-numpy}; d063-d085; vnote subject:pandas and subject:numpy; c/sql-vs-pandas | Daily lessons per subtopic; the notes are subject overviews | notes, vnote maps |
| API auth / pagination | e105, e106 and a163 (analyst path re-teaches both); python-api-integration | e105, e106 | a163, note |
| Python track | 21 notes and d001-d030 cover the same ground (e.g. python-comprehensions and d018) | note | Daily lesson |
| SCD, star schema, CDC, incremental | n/warehousing and n/etl notes; e144-e148, e125-e127; n/dbt/dbt-snapshots | note | Daily, dbt note |
| Revision | cheatsheet.md; shortcuts (113 items) + comparisons.md + interview-revision.md; c/{sql-interview-questions-for-data-analysts, leetcode-sql-patterns}; per-note `## Quick revision`; 150 flashcards | cheatsheet (SQL), shortcuts per category | all others are Revision Notes |
| Subject maps | 17 mind maps; 5 vnote subject maps (sql, python, pandas, numpy, data-engineering, built from problems, not theory); map sql-roadmap; map python-track | the mind map for the subject | vnote subject map tagged as a visual summary |

29 of 33 concept guides are already cross-linked from note `guides:` front matter. 4 guides have no note equivalent and stand alone: `sql-vs-pandas`, `sql-for-excel-users` (bridges), and `leetcode-sql-patterns`, `sql-interview-questions-for-data-analysts` (Revision Notes).

## 4. Broken or inaccessible content

| Check | Method | Result |
|---|---|---|
| Internal markdown links and `href` / `to` / `link` fields in content md + JSON | 450 links scanned against routes.tsx plus every dynamic slug set (notes, concepts, patterns, lessons, sets, projects, python, scenarios, maps, questions, topics, cases, debug, datasets, learn topics, learn paths, Daily days, vnote hrefs) | **0 broken.** The scanner first flagged 7, all `/visual-notes/dataset/lab-*`. They are valid: built from `LAB_META`, not `dataset-meta.json`. |
| Route literals in TS/TSX (`/notes/…`, `/concepts/…`, `/learn/topic/…`, `/visual-notes/…` etc.) | 277 literals | 1 unresolved: `help/types.ts → /questions/q25-x`, a doc-comment example. Not a link. |
| Front-matter cross-refs | note prerequisites, related, patterns, guides, projects; concept related; pattern notes, guides; python `topic`; mind-map `note` and `pattern` | **0 dangling.** Every note has title, description and difficulty. Note slug equals file name for all 167. Python ids unique (170). |
| Empty or stub files | `find content -size -300c`; word counts | **None.** Smallest: lesson 282 words (interactive), note 540 (`lead`), concept 832, pattern 393, Daily 1,744, python exercise 312. |
| Routes with no nav entry (`lib/navigation.ts`, 63 targets) | route list diff | The 13 `/visual/*` tools are reached only through the `/visual` hub and 13 Learn-topic links. `/workspace` is reached only through deep links (WorkspaceSide, workspaceLinks). Account and admin routes are expected. All content indexes are in nav: notes, concepts, patterns, shortcuts, cheatsheet, mindmaps, visual-notes, study-notes, flashcards. |
| Pages without an index | — | `/shortcuts/comparisons` and `/shortcuts/interview-revision` are linked only from ShortcutsPages and InterviewSetPages, with a hard-coded `paths` list in routes.tsx. A third md page would not be prerendered. |
| Metadata gaps (not errors) | — | Concept guides lack difficulty, category and subject. Notes lack tags and summary (`description` is the summary). Daily md has no front matter (metadata lives in curriculum.json). Difficulty uses two vocabularies: Beginner–Expert (notes, lessons, patterns) and Easy/Medium/Hard (questions, python, vnotes, scenarios). The library needs one mapping table. |
| Count drift | — | `registry.json` is current (test passes). The brief's "6 dataset notes" is out of date: there are 13. |

## 5. ID systems and recommended stable-ID scheme

| System | Form | Where | Notes |
|---|---|---|---|
| Note slug | `inner-join`, `python-oop`, `dwh-star-schema` (SQL unprefixed, tracks prefixed) | file name, `/notes/:slug`, Learn topic id | globally unique across 167 |
| Learn topic id | note slug, or analytics phase id (`excel`, `eda`, …) | `lib/learnTopics.ts` | 178 |
| Concept guide slug | `window-functions` | file name | collides with other namespaces |
| Pattern / map / lesson / set / project / scenario slug | bare slug | front matter | — |
| SQL question | number + slug `q01-product-revenue`; topic slug (16) | public/data | — |
| Python exercise | `PY-075` id + slug; `topic` = note slug | front matter | — |
| Daily | `d001`, `a091`, `e091`; phase id; path common/analyst/engineer | curriculum.json | `python-fundamentals` is both a phase id and a note slug |
| Visual Note | `${kind}:${key}`, kinds dataset, subject, sql, python | `lib/vnotes/types.ts` | route `/visual-notes/:kind/:key` |
| Mastery topic | `sql:<topic>` (16), `python:<category>` (6), `pandas:*` (4), `numpy:*` (1) | `lib/learning/topics.ts` | 27 topics |

**Bare-slug collisions across namespaces: 25.** Examples: `cte` (note, guide, question topic), `window-functions` (guide, map, lesson, question topic), `transactions` (note, lesson), `running-totals` (note, python exercise), `inactive-customers` (pattern, scenario). A bare slug can never be a library id.

**Progress keys that must not break.** localStorage key `sqlp.public.progress`, synced to Supabase `profiles.state` except `recent`:
- `read: { [noteSlug]: iso }`: bare note slug, written only by NotesPages via `markNoteRead`.
- `bookmarks: ["note:<slug>", "pattern:<slug>", "map:<slug>", "q:<n>", "py:<slug>", "scenario:<slug>", "vn:<kind>:<key>"]`
- `recent: [{key: "note:…"|"pattern:…"|"map:…", path}]` (local only).
- `answers["<noteSlug>#<i>"]`, `lessons["<lessonSlug>#<i>"]`, `revision["sql:<n>"|"py:<slug>"]`, Daily `revision` keys `"day:<id>"`, `daily.days[<dayId>]`, `revisionMarks` (free text), `cards[<qNumber>]`.
- Supabase table `progress` (`question_number`).
- Visual Notes local stores: `sqlp.vnotes.recent.v1` (NoteId), `sqlp.vnotes.downloads.v1`.
- Projects: `sqlp.project.<slug>`.
- Concept guides, shortcuts, cheatsheet and mind maps have no read state.

**Recommendation.**
1. **Library entry id = the existing typed resource key**, reusing the prefixes that bookmarks already use: `note:<slug>`, `pattern:<slug>`, `map:<slug>`, `vn:<kind>:<key>`, `q:<n>`, `py:<slug>`. Add `guide:<slug>` (the Learn hub's existing ResourceType name for concepts), `day:<dayId>` (matches the Daily revision prefix), `lesson:<slug>`, `sheet:cheatsheet`, `shortcut:<category>` and `shortcut-page:<slug>`. Bookmarks, recent and read then work unchanged. Do not invent a parallel `kl:` id for content that already has a key.
2. **Topic grouping key = `<subject>/<slug>`**, with subject one of `sql`, `python`, `api`, `de`, `pandas-numpy`, `devtools`. Use the canonical note slug where one exists (e.g. `sql/inner-join`); this is a grouping label, not storage. It maps onto the Learn hub's 4 subjects through a lookup table; mastery topics (`sql:*` etc.) stay separate and are linked.
3. **New theory notes go in `content/notes/<new-category>/<slug>.md`** with the existing front matter. They then inherit `note:<slug>`, `read[slug]`, Learn topic pages, bookmarks, mind-map linking and the prerender `paths` with no new storage. New slugs must be **subject-prefixed** (`api-`, `de-`, `dev-`, `python-`, `sql-`) and checked against all 25 collision namespaces. New categories `api`, `de-foundations` and `devtools` need entries in `NOTE_CATEGORIES`. `subjectOfCategory()` currently maps any non-SQL, non-python category to "engineering"; Agent B should decide whether `api` and `devtools` get their own Learn subject.
4. **Never rename or move** an existing slug, file, phase id or vnote key. Add aliases only. Add `kind` (one of the six) and optional `tags` and `summary` fields to new front matter; existing parsers ignore unknown keys (`splitFrontmatter`).

## 6. Prioritised new concept notes (gap list: 40)

Ranked within each subject; ★ marks the top 10 overall. Each entry gives the proposed note slug (library id `note:<slug>`) and its difficulty (B, I or A). All prerequisites listed are existing note slugs unless they are marked new.

### APIs / HTTP (category `api`, 12)
| Rank | Proposed id | Title | Difficulty | Prerequisites | Link to existing |
|---|---|---|---|---|---|
| ★1 | api-client-server | Client-server model and how the web talks | B | python-fundamentals | e101, /visual/api |
| ★2 | api-http-fundamentals | HTTP fundamentals: messages, verbs, versions, HTTPS | B | api-client-server | e101, e102, python-api-integration |
| ★3 | api-request-response-lifecycle | The request/response lifecycle (DNS → TLS → server → response) | B | api-http-fundamentals | /visual/api, e103 |
| 4 | api-headers | HTTP headers: content type, auth, caching, negotiation | B | api-http-fundamentals | e102, e105 |
| 5 | api-url-path-query-params | URL anatomy: path parameters vs query parameters | B | api-http-fundamentals | e103, e106 |
| 6 | api-request-bodies | Request bodies and content types (JSON, form, multipart) | B | api-headers | e102, e104, python-csv-json |
| ★7 | api-oauth2 | OAuth 2.0 flows, scopes, access and refresh tokens | I | api-headers | e105, a163, cloud-iam |
| 8 | api-idempotency | Idempotency in APIs: safe methods, Idempotency-Key, retries | I | api-http-fundamentals | e102, e107, etl-idempotency, etl-retries |
| 9 | api-filtering-sorting | Filtering, sorting and field selection in REST APIs | I | api-url-path-query-params | e106, limit-offset |
| 10 | api-webhooks | Webhooks: push delivery, signatures, retries | I | api-idempotency | e107, e108, etl-streaming-fundamentals |
| 11 | api-versioning | API versioning and backward compatibility | I | api-http-fundamentals | e134 (contracts) |
| 12 | api-openapi | OpenAPI / Swagger: describing and generating APIs | I | api-request-bodies | python-api-integration, dev-fastapi (new) |

### Python (category `python`, 6)
| Rank | Proposed id | Title | Difficulty | Prerequisites | Link to existing |
|---|---|---|---|---|---|
| ★4 | python-type-hints | Type hints, typing and static checking | I | python-functions, python-variables-data-types | d016, python-oop |
| ★5 | python-oop-principles | Encapsulation, polymorphism, abstraction and duck typing | I | python-oop | d024, d025 |
| 3 | python-async | async / await and asyncio for I/O-bound work | A | python-functions, python-api-integration | d026 (generators), e103, e107 |
| 4 | python-memory-management | References, mutability, copying and garbage collection | I | python-variables-data-types, python-collections | d084, d026 |
| 5 | python-debugging | Debugging: tracebacks, pdb / breakpoint, logging for diagnosis | B | python-exceptions | python-logging, d021, d061 |
| 6 | python-concurrency (opt) | Threads, processes and the GIL | A | python-async (new) | spark-distributed-computing |

### Data Engineering (category `de-foundations`, or existing etl/warehousing folders, 7)
| Rank | Proposed id | Title | Difficulty | Prerequisites | Link to existing |
|---|---|---|---|---|---|
| ★6 | de-fundamentals | What data engineering is: lifecycle, roles, the modern stack | B | — | etl-architecture, elt-architecture, dwh-architecture, e120, map etl-track |
| ★8 | de-kafka | Apache Kafka: topics, partitions, consumer groups, delivery semantics | I | etl-streaming-fundamentals | etl-change-data-capture, spark-partitioning |
| 3 | de-data-observability | Data observability: freshness, volume, schema, distribution, SLAs | I | etl-pipeline-monitoring | airflow-monitoring, cloud-monitoring, e130, e139 |
| 4 | de-data-lineage | Data lineage: column and table lineage, impact analysis | I | de-fundamentals (new) | dbt-documentation, dbt-sources |
| 5 | de-data-governance | Governance: catalog, ownership, access, PII, retention | I | de-data-lineage (new) | cloud-security, cloud-iam, cloud-data-lakes |
| 6 | de-file-formats (opt) | File formats: CSV, JSON, Parquet, Avro, ORC | B | etl-extraction | spark-partitioning, cloud-object-storage (Parquet: 23 notes, no dedicated one) |
| 7 | de-distributed-systems (opt) | Distributed systems basics: replication, sharding, CAP | A | spark-distributed-computing | dwh-partitioning |

### SQL (category `advanced-sql`, 3)
| Rank | Proposed id | Title | Difficulty | Prerequisites | Link to existing |
|---|---|---|---|---|---|
| ★9 | sql-stored-procedures-functions | Stored procedures and user-defined functions (PL/pgSQL) | I | transactions, views | etl-change-data-capture, d060 |
| 2 | sql-locks-concurrency | Locks and concurrency: lock modes, deadlocks, isolation anomalies | A | transactions | primary-foreign-keys, query-optimization, d060 |
| 3 | sql-triggers (opt) | Triggers: audit, CDC and their costs | A | sql-stored-procedures-functions (new) | etl-change-data-capture, e127 |

### Developer Tools / Backend (category `devtools`, 9)
| Rank | Proposed id | Title | Difficulty | Prerequisites | Link to existing |
|---|---|---|---|---|---|
| ★10 | dev-docker | Docker: images, Dockerfile, layers, containers, Compose | B | — | e155, airflow-architecture, cloud-compute |
| 2 | dev-backend-architecture | Backend architecture: layers, stateless services, queues, caching | I | api-http-fundamentals (new) | etl-architecture, cloud-compute |
| 3 | dev-fastapi | FastAPI: routes, path/query params, validation, docs | I | python-type-hints (new), api-url-path-query-params (new) | python-api-integration, api-openapi (new) |
| 4 | dev-postgresql-server | PostgreSQL as a server: psql, roles, databases and schemas, config, VACUUM, backup | I | intro-to-sql | map postgresql-fundamentals, d031, python-database-connectivity, e155 |
| 5 | dev-cloud-fundamentals | Cloud fundamentals: IaaS / PaaS / SaaS, regions, shared responsibility | B | — | cloud-aws-overview, cloud-gcp-overview, cloud-azure-overview, cloud-security |
| 6 | dev-deployment | Deployment: environments, releases, rollbacks, config | I | dev-docker (new) | dbt-deployment, e156, e122 |
| 7 | dev-ci-cd | CI/CD pipelines with GitHub Actions | I | dev-deployment (new) | e140, dbt-deployment, d030 |
| 8 | dev-testing-strategy | Testing strategy: unit vs integration vs API tests, test databases | I | — (pytest in d061, d062) | d061, d062, e138 |
| 9 | dev-pydantic (opt) | Data validation with pydantic models | I | python-type-hints (new) | etl-data-validation, e134 |

### Pandas / NumPy (0 new)
All 14 target topics are FD in d063-d085. Reuse them; do not author new notes.

### Not proposed, reused instead
These are FD or F with a canonical existing item: execution plans (d058), ACID (transactions), operators (d003), strings (d004, d005), scope (d016), iterators/generators (d026), decorators and context managers (d027), testing (d061, d062), REST, methods, status codes, JSON, auth, pagination, rate limits, retries, errors and requests (e101-e108), data quality (e132-e141), Git (d030), Linux and shell (d029, e153, e154), env vars (e122), lakehouse (cloud-data-lakes).

Daily lessons are course-paced and path-gated: e101-e180 are engineer-path, a091-a180 analyst-path. The library should open them directly by `/daily/day/:n` (common days) or `/daily/:path/day/:n` (analyst and engineer days). Both are already prerendered for all 270.
