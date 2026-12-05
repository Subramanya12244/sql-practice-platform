# Visual Notes, Agent B: dataset and subject notes

Scope: `lib/vnotes/datasets/*`, `lib/vnotes/subjects/*`, `content/vnotes/datasets/*`, `lib/vnotes/providers/datasets.ts`,
`lib/vnotes/providers/subjects.ts`, tests `src/test/vnotesDatasets.test.ts` and `src/test/vnotesSubjects.test.ts`.
Nothing is committed. No file outside this list was edited.

## Files

| File | What it holds |
|---|---|
| `lib/vnotes/datasets/schema.ts` | `parseDdl(sql)`, `fromSchemaJson(schema)`, `relationsOf`, `subsetEr`, `erProblems`, `pkColumns` (pure) |
| `lib/vnotes/datasets/types.ts` | `DatasetIndexEntry`, `DatasetContent` (authored), `DatasetGenerated` (test-verified data), `DatasetQuery`, `DatasetSample`, `DatasetFact` |
| `lib/vnotes/datasets/build.ts` | `buildDatasetNote({ entry, tables, schemaSource, content?, generated? })`: full or fallback note (pure) |
| `lib/vnotes/datasets/sql.ts` | `sampleSql(sample)`, `toCell(value)` (PGlite value → note cell) |
| `content/vnotes/datasets/<id>.ts` | Authored narrative, queries, samples, facts for northwind, hr, sales, ecommerce, banking, inventory |
| `content/vnotes/datasets/generated/<id>.json` | Row counts, DDL schema (non-Northwind), sample rows, query results, Northwind question links |
| `content/vnotes/datasets/index.ts` | `AUTHORED_DATASETS`: lazy loader per dataset (narrative + generated JSON) |
| `lib/vnotes/subjects/build.ts` | `buildSubjectNote(subject, catalog)`, `SubjectCatalog`, `SUBJECT_IDS`, `SUBJECT_TITLE` (pure) |
| `lib/vnotes/datasets/load.ts` | Lazy loader: `DEFAULT_DATASET_DEPS`, `datasetEntries`, `buildDatasetEntry`, `loadDatasetNoteWith`, `NORTHWIND_ENTRY` |
| `content/vnotes/datasets/generated/dataset-meta.json` | Precomputed `NoteMeta[]` for the hub (generated, test-checked) |
| `lib/vnotes/subjects/load.ts` | Lazy `loadSubjectCatalog()` (the app's loaders + C's `pySubjectOf`) |
| `lib/vnotes/subjects/subject-meta.json` | Precomputed `NoteMeta[]` for the hub (generated, test-checked) |
| `lib/vnotes/providers/datasets.ts` | `datasetProvider`, `loadDatasetNote`, `configureDatasetNotes` (light: stored meta + lazy `load`) |
| `lib/vnotes/providers/subjects.ts` | `subjectProvider`, `loadSubjectNote`, `configureSubjectNotes` (light: stored meta + lazy `load`) |

## Data sources

- Northwind schema: `public/data/schema.json`, loaded with `loadSchema()` (lib/data getJSON, the same fetcher the prerender swaps).
- Other schemas: the DDL in `public/data/datasets/<id>.sql`, parsed by `parseDdl`. Built-in datasets store the parsed schema in
  `generated/<id>.json` so no `.sql` file is downloaded or bundled at page view.
- Dataset list: `getJSON("/data/datasets/index.json")` plus Northwind (`NORTHWIND_INFO` from lib/datasets).
- Northwind practice links: `public/data/q/<slug>.json` `tables`, filtered to real schema table names (the field also
  holds words such as "aliased", "twice", "e1"; they are dropped). Stored in `generated/northwind.json` `questionsByTable`.
- Subjects: `loadIndex()`, `loadTopics()` (lib/data), `loadExerciseIndex()` + `getExerciseStage` + `PY_STAGES` (lib/pyExercises, front
  matter only, no solutions), `PY_CATEGORIES` / `PY_SKILLS` (lib/pyPractice), `loadAllGuides()` (lib/content, `/concepts/<slug>`),
  `loadNoteIndex()` + `NOTE_CATEGORIES` (lib/learning, `/notes/<slug>`), `LEARN_PATHS` (lib/learnPaths) with `PHASE_BY_ID` (lib/daily).
  Exercise subject = Agent C's `pySubjectOf` (re-exported by providers/python): python 130, data-engineering 24, pandas 12, numpy 4.

## Dataset note sections

Every authored note (all six) has, in order: `introduction` (doodle, narrative, table of tables with measured row counts and grain),
`overview` (mind map: table groups + "Practises" branch), `context` (business + technical), `purpose`, `tables`, `columns`
(glossary; type and PK/FK tags come from the schema), `keys` (PK/FK table generated from the schema + definitions), `relationships`
(full ER, `columns: "keys"` when more than 6 tables, plus one bullet per FK and an advanced callout for self-references),
`join-paths` (focused ER per key path), `samples`, `concepts` (links to `/concepts/<slug>`), `questions`, `use-cases`,
`query-<id>` (one section per example: question, SQL, flow of its logic, explanation, real first rows, optional callout),
`watch-outs`, `observations` (verified facts + takeaways); Northwind adds `practice` (questions per table).

| Dataset | Tables | Example queries (kinds) | Samples | Observations | Extra verified numbers |
|---|---|---|---|---|---|
| northwind | 8 | 5: join, aggregation, subquery (CTE + scalar subquery, the owner's "above average" example), window (RANK per category), self-join | 8 tables | 6 | 11 |
| hr | 6 | 5: join (incl. self-join), aggregation, correlated subquery, window (DENSE_RANK ties), recursive CTE | 6 | 7 | 11 |
| sales | 7 | 5: join, conditional aggregation, NOT EXISTS, window (running total), CTE quota attainment | 7 | 5 | 11 |
| ecommerce | 7 | 5: join with category-tree self-joins, conditional aggregation, NOT EXISTS, window (ROW_NUMBER + LAG), data-quality (double charges) | 7 | 5 | 8 |
| banking | 5 | 5: join, aggregation (default rates), NOT EXISTS, window (running net movement), data-quality (duplicate postings) | 5 | 6 | 8 |
| inventory | 7 | 5: join, aggregation (value, fill %), NOT EXISTS + scalar subquery, window (top 2 per site), recursive CTE (category paths) | 6 | 5 | 8 |

Northwind key paths: order → customer, order → order_details, order_details → products → categories, products → suppliers,
employees → manager. Practice links: every question whose `tables` names a table (customers 56, orders 76, order_details 62,
products 45, categories 21, employees 35, suppliers 17, shippers 10); `related` holds each question once as
`{ kind: "problem", id: "sql:<slug>", href: "/questions/<slug>" }`.

## How rows and numbers are verified (`src/test/vnotesDatasets.test.ts`)

- Schema: for all 6 datasets, the extracted ER schema equals the live PGlite catalog (`describeWith`) on tables, column order,
  PK, FK target, NOT NULL and (DDL datasets) normalised type. Self-references checked: hr `employees.manager_id`,
  ecommerce and inventory `categories.parent_id`. A synthetic DDL covers composite PKs, table-level FKs, quoted names,
  `REFERENCES t` without a column, CHECK/DEFAULT clauses and INSERTs.
- Generated data: the test recomputes counts, schema, sample rows (`sampleSql`), example-query results (first `show ?? 5` rows +
  total row count) and Northwind question links on the real data in PGlite (`runRaw`, the app's rolled-back runner), then
  deep-equals `generated/<id>.json`. Regenerate after content changes: `VN_UPDATE=1 npx vitest run src/test/vnotesDatasets`
  (review the diff; the normal run fails on any drift).
- Narrative numbers: every `observations` entry and every `verify` entry (numbers quoted in glossary, captions, explanations and
  watch-outs) runs its SQL and must equal `expect` exactly.
- Content integrity: table descriptions and mind-map groups cover exactly the real tables; glossary/sample columns exist; key
  paths are connected by real FKs; concept guide slugs exist; queries start with SELECT/WITH and end with ORDER BY; flow edges
  reference real nodes and are not self-loops; annotations point at real lines; required query kinds (join, aggregation,
  subquery, window) present.
- Built notes (through the provider, with the filesystem JSON fetcher): unique section ids, all required sections, ≥4 query
  sections, `missing` empty, status `complete`, every ER block's relations reference tables/columns in that block, table rows
  match column counts, no spoiler code.
- Cell format (`toCell`): `date` → `YYYY-MM-DD`; `timestamp` → `YYYY-MM-DD HH:MM:SS` (a timestamp at exactly midnight prints as a
  date); `numeric` stays the exact decimal string PGlite returns (as the result grid shows it); integers and `real` are numbers.

Result on 2026-12-05: `npx vitest run src/test/vnotesDatasets src/test/vnotesSubjects` → 2 files, 53 tests passed.
`npx tsc -b` → 0 errors. `npx eslint` on all B files → clean.

## Fallback (dataset without authored content)

A dataset present in `index.json` with `<id>.sql` but no entry in `AUTHORED_DATASETS` gets a note with no code change:
introduction (index.json description + per-table column count/PK), overview mind map (table names), tables, column glossary
(every DDL column: type, PK, FK target, nullability), keys, relationships ER, and `watch-outs` from index.json `edgeCases` when
present. No sample rows and no queries (nothing runs PGlite at page view). Status `partial`; `missing` lists: business/technical
context, purpose, table descriptions, focused join paths, sample records, SQL concepts, analytical questions, business use cases,
example queries, observations and takeaways. If the DDL cannot be read: introduction-only note, `missing` includes
"schema (DDL not available)". Tested with a synthetic in-memory dataset (`clubs`, self-reference included) injected via
`configureDatasetNotes({ index, sqlText })`.

DDL loading for the fallback: browser `fetch("/data/datasets/<id>.sql")`; in Node (prerender, tests) `node:fs` reads
`<cwd>/public/...`, then `<cwd>/$DF_DIST|dist-site/...` (dynamic import with `@vite-ignore`, never reached in the browser).
build-site runs from `frontend/`, so `public/` resolves. A cleaner hook would be a text fetcher in `build-site.mjs`
(`configureDatasetNotes({ sqlText })`); that file is not mine (F).

To upgrade a Phase 6 (or any new) dataset to `complete`: add `content/vnotes/datasets/<id>.ts` (a `DatasetContent`), add one line
to `AUTHORED_DATASETS`, create `generated/<id>.json` as `{"id":"<id>","counts":{},"samples":{},"queries":{}}`, run the test with
`VN_UPDATE=1`, then run it normally. The test iterates over index.json, so the new dataset is covered automatically (and
"covers every built-in dataset" fails until content exists, by design).

## Subject notes

Sections: `overview` (mind map), `practise` (difficulty table), `concepts` (most frequent concepts with counts),
`learning-order`, `problems` (links to `/visual-notes/sql/<slug>` or `/visual-notes/python/<slug>`), `concept-pages`.
All counts are computed from the catalogue; the test recomputes them from the files independently.

- **sql**: mind map = 16 practice topics with question counts (children = the topic's 3 most frequent concepts); difficulty per
  topic; top 12 concepts; order = topics.json folder order, then the SQL Developer path phases (Daily days 31–60); 150 problem
  links; concept guides whose front-matter `questions` hit the bank; theory-note counts per SQL note category; link to the
  Northwind dataset note.
- **python** (130): mind map = 5 practice categories (etl goes to data-engineering) with counts and top topics; difficulty per
  category; order = the 14 PY stages with counts, then Python fundamentals/intermediate/testing phases; theory notes `/notes/<topic>`.
- **pandas** (12) / **numpy** (4): mind map by skill (PY_SKILLS labels) with exercise titles; order = the pandas/numpy Daily phase
  of the Python for Data path, then exercises in stage order; `/notes/python-pandas` or `/notes/python-numpy`; pandas also links
  `/concepts/sql-vs-pandas`.
- **data-engineering** (24, category etl): mind map by skill; order = the Data Engineer path phases; theory notes of the path's
  note categories (etl, warehousing, airflow, spark, dbt, cloud), the path's practice tools; a tip pointing at the files and
  processing exercises that stay in the Python subject (the brief mentioned files/processing as DE-related; the coordinator
  asked to follow C's `pySubjectOf`, so they are not counted as DE).

`RelatedLink` kinds used: `problem` (questions / problem notes, with `id`), `dataset` (playground; Northwind note from the SQL
subject), `note` (dataset notes → `subject:sql`), `concept` (`/concepts/*`, `/notes/*`), `lesson` (`/learn/path/*`, DE tools).

## Hub list() cost (coordinator request, 2026-12-05)

`list()` of both providers returns precomputed NoteMeta (same pattern as C's sql-meta.json / py-meta.json). The tests check
stored meta == `metaOf(build)` for every dataset and subject and that `list()` returns it; `VN_UPDATE=1` refreshes both files.
A dataset in index.json without stored meta (new, unauthored) is still built on the fly via the lazy loader; a stored dataset
removed from index.json is dropped from the list. Tests that inject `authored` or a subject catalogue make `list()` build.

Measured with `DF_DIST=dist-site-vn-b npm run build:site` (output deleted afterwards); "closure" = statically imported chunks
outside the entry's closure; sizes raw / gzip:

| | before | after |
|---|---|---|
| datasets provider chunk (+ static closure) | 15,613 / 6,127 B (16,351 / 6,581 B) | 4,404 / 1,760 B (5,142 / 2,214 B) |
| chunks list() loaded dynamically (datasets) | 12 content chunks, 178,437 / 51,759 B | none |
| subjects provider chunk (+ static closure: md, pyNote, types) | 11,887 / 4,484 B (37,627 / 13,337 B) | 3,107 / 1,265 B (3,845 / 1,719 B) |
| loaded by subjects list() | the whole catalogue: ~170 exercise markdown chunks (~677 KB / 257 KB), all concept guides and theory-note markdown (several hundred KB more), curriculum | none |

The markdown totals are approximate (chunks matched by file name). Prerender still renders full notes (checked
`/visual-notes/dataset/{northwind,hr}` and `/visual-notes/subject/{sql,pandas}` in that build).

## Open issues

- The subject meta changes whenever the catalogue changes (a new question or exercise): the test then fails until
  `VN_UPDATE=1` is run, like C's meta files.
- The example-query flows are authored per query (not generated with `buildGraphs`); they are checked structurally, not
  against the SQL AST.
- index.json `edgeCases` are not used for the six authored notes: each has its own verified `watchOuts`. One upstream edge case is
  inaccurate: hr says "Salaries rounded to 1000s", but salaries are multiples of 500 (e.g. 206,500). Sales says line prices
  "may differ" from list price; in the data they never do. Fallback notes still show edgeCases verbatim (unverified).
- Northwind `q/*.json` `tables` contains non-table words; links ignore them. Worth cleaning in the question data (not mine).
- `toCell` prints a midnight timestamp as a date only.
