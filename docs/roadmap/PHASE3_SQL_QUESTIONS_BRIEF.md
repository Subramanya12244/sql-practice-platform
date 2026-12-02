# Phase 3: authoring brief for new SQL practice questions (SQL-011)

Status: brief only. The question sources live in the sibling repository `northwind-sql-practice` (`Q##_<Title>.md` and `Q##_<Title>.sql`, format in its `STYLE.md`). This phase did not edit it. The owner adds the questions there and rebuilds the public data with `scripts/build_public_data.py` and `frontend/scripts/build-expected-output.ts`.

This file is generated: `cd frontend && npx vite-node scripts/build-sql-questions-brief.ts` (add `--check` to fail when it is stale; `src/test/siteSqlContent.test.ts` does that in CI). Every reference query below was run on the reduced PGlite database the learner runs on (`frontend/public/data/northwind.sql`, 91 customers, 100 orders, 77 products, 250 order lines) through the grader's own `runRaw`, and every result shown is what it returned. Nothing was computed on the full public Northwind. The audit finding is SQL-011 in `docs/audit/parts/agent-1-sql.md`.

## What is in this brief

- 16 beginner questions (single table, no JOIN, GROUP BY, CTE or window) so a new learner has an on-ramp before Q1: proposed numbers Q209 to Q224, new topic folder `00_Basics_Select_Filter`.
- 19 gap-filling questions for PostgreSQL features the notes teach but the bank never grades: ROLLUP, GROUPING SETS, CUBE, GROUPING(), DISTINCT ON, RANGE and GROUPS frames, IS DISTINCT FROM, FETCH FIRST WITH TIES, OFFSET/FETCH, LATERAL, JSONB, views. Proposed numbers Q225 to Q243.
- What could not be turned into a graded question (MERGE, indexes, EXPLAIN) and why.
- Ordering: how to present the ladder.

## Authoring rules that apply to every entry

- Question numbers are proposals: the bank ends at Q208 (numbers 1-58, 61-97, 147-208 exist). Keep the numbers of existing questions and slugs as they are.
- Difficulty is Easy, Medium or Hard only (the label set is now enforced in this repository: see below).
- Each question needs the usual sections of `STYLE.md` (approach, mistakes, why it works, pitfalls, follow-ups, takeaway). The "Problem text", "Learning goal", concepts and reference query below are the specified part; the prose is the author's.
- Every problem text that depends on row order names its tie-breakers, so the answer is unique (audit SQL-002, SQL-003). The `orderBy` keys listed are for the question file's `orderBy` field; where it says order is by expression, store `sortRequired: true` and no `orderBy`.
- Run `build-expected-output.ts` after adding the files so the sample table in "Expected output" is the real first rows. The "Verified result" below is the source of truth for the first rows; this is the same sample the Phase 1 tooling produces.
- Results below are on the reduced dataset: 100 orders instead of 830, every customer has a NULL region, order dates run 1996-1998 every few days, each shipper handled the orders of one single year. Do not copy answers from public Northwind tutorials.
- `Safety policy` is what `derivePolicy` (`workspace/adapters/sql/policy.ts`) derives from the reference, i.e. what the page will allow the learner to run. All entries except the view question are read-only, like the rest of the bank.

## Done inside this repository (the code part of SQL-011)

- Difficulty labels: Q93 (Advanced), Q96 and Q97 (Expert) are now Hard in `public/data/index.json` and the three question files; `scripts/build_public_data.py` maps Advanced/Expert to Hard so a rebuild keeps it; `lib/data.ts` (`normalizeDifficulty`, used by `loadIndex` and `loadQuestion`) does the same at load time; `lib/readiness.ts` uses it for `hardSolved` and the efficiency target. Owner action in the sibling repo: change `**Difficulty:** Advanced/Expert` to `Hard` in Q93, Q96, Q97 (`.md` and the `.sql` header) so the source agrees.
- Ordering metadata: none lives in this repository. The question list is ordered by number, the "next question" and recommendation code sorts by difficulty then number. A ladder therefore comes from numbering or from a new field, see "Ordering".

## Ordering

The bank is ordered by question number (Q1-Q208, mixed difficulty), and existing numbers and slugs must not change. New numbers start at Q209, so by number alone the beginner on-ramp would sit after Q208. To show it first the question list needs a display-order field: a `ladder` integer in the question file, read by `QuestionsPage` as a sort key before `number` and by the recommendation code in `solveAnalytics`. That is a code change, not part of this phase. Until it exists the beginner questions are found through the Easy filter and through their own topic page (`00_Basics_Select_Filter`).

## Not turned into graded questions

- **MERGE.** It works on the practice database (PostgreSQL 18 in PGlite: `MERGE ... RETURNING merge_action()` verified inside a CTE), but `checkSqlPolicy` refuses both a bare MERGE and a MERGE inside a CTE (a test in `siteSqlContent.test.ts` records that), so a learner could not run the reference. A graded MERGE question needs the policy to learn MERGE first (an exact grant derived from the reference, like the ones Q184-Q189 use for INSERT/UPDATE/DELETE). Not done here: it is a change to the safety boundary.
- **Indexes and EXPLAIN reading.** A result-graded question cannot check "which plan did PostgreSQL choose": plan text and costs depend on statistics and are not stable. Keep them as lesson exercises and scenarios.
- **Views** are included (Q242) because the `own-tables` policy level allows CREATE VIEW in the same script.

## Beginner ladder (16)

| Q | Title | Level | Rows | Policy |
| --- | --- | --- | --- | --- |
| Q209 | List All Categories | Easy | 8 | read-only |
| Q210 | Customers In Germany | Easy | 11 | read-only |
| Q211 | Countries Our Customers Live In | Easy | 21 | read-only |
| Q212 | Products Priced Above 50 | Easy | 7 | read-only |
| Q213 | Mid-Priced Products | Easy | 29 | read-only |
| Q214 | Customers In North America | Easy | 21 | read-only |
| Q215 | Five Cheapest Products | Easy | 5 | read-only |
| Q216 | Product Catalogue Page 2 | Easy | 10 | read-only |
| Q217 | Companies Starting With A | Easy | 4 | read-only |
| Q218 | Orders Not Shipped Yet | Easy | 15 | read-only |
| Q219 | Stock Value Of Active Products | Easy | 69 | read-only |
| Q220 | Employee Directory | Easy | 9 | read-only |
| Q221 | How Many Orders, How Many Shipped | Easy | 1 | read-only |
| Q222 | Price Summary | Easy | 1 | read-only |
| Q223 | Heavy Freight Orders In 1997 | Easy | 20 | read-only |
| Q224 | Beverages And Condiments By Price | Easy | 24 | read-only |

#### Q209 · List All Categories

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `categories`.
- Concepts: SELECT · ORDER BY.
- Learning goal: First query: choose columns and sort.
- Problem text: Return every product category with its id, name and description, in id order.
- Grading: sortRequired true, orderBy category_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT category_id, category_name, description
FROM categories
ORDER BY category_id;
```

Verified result on the practice database: 8 rows, columns `category_id, category_name, description`, result fingerprint `66a712eb8ec5`.

| category_id | category_name | description |
| --- | --- | --- |
| 1 | Beverages | Soft drinks, coffees, teas, beers, and ales |
| 2 | Condiments | Sweet and savory sauces, relishes, spreads, and seasonings |
| 3 | Confections | Desserts, candies, and sweet breads |
| 4 | Dairy Products | Cheeses |
| 5 | Grains/Cereals | Breads, crackers, pasta, and cereal |
| 6 | Meat/Poultry | Prepared meats |
| 7 | Produce | Dried fruit and bean curd |
| 8 | Seafood | Seaweed and fish |

#### Q210 · Customers In Germany

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `customers`.
- Concepts: WHERE · text equality · ORDER BY.
- Learning goal: Filter rows with WHERE; strings are quoted with single quotes.
- Problem text: Return the id, company name and city of every customer in Germany, sorted by company name.
- Grading: sortRequired true, orderBy company_name, customer_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT customer_id, company_name, city
FROM customers
WHERE country = 'Germany'
ORDER BY company_name, customer_id;
```

Verified result on the practice database: 11 rows, columns `customer_id, company_name, city`, result fingerprint `8fed212de2ce`.

| customer_id | company_name | city |
| --- | --- | --- |
| ALFKI | Alfreds Futterkiste | Berlin |
| BLAUS | Blauer See Delikatessen | Mannheim |
| WANDK | Die Wandernde Kuh | Stuttgart |
| DRACD | Drachenblut Delikatessen | Aachen |
| FRANK | Frankenversand | München |
| KOENE | Königlich Essen | Brandenburg |
| LEHMS | Lehmanns Marktstand | Frankfurt a.M. |
| MORGK | Morgenstern Gesundkost | Leipzig |
| OTTIK | Ottilies Käseladen | Köln |
| QUICK | QUICK-Stop | Cunewalde |
| TOMSP | Toms Spezialitäten | Münster |

#### Q211 · Countries Our Customers Live In

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `customers`.
- Concepts: DISTINCT · ORDER BY.
- Learning goal: Remove duplicates with DISTINCT.
- Problem text: List each country that has at least one customer, once, in alphabetical order.
- Grading: sortRequired true, orderBy country. Safety policy derived from the reference: `read-only`.

```sql
SELECT DISTINCT country
FROM customers
ORDER BY country;
```

Verified result on the practice database: 21 rows, columns `country`, result fingerprint `0c672e76f97a`.

| country |
| --- |
| Argentina |
| Austria |
| Belgium |
| Brazil |
| Canada |
| Denmark |
| Finland |
| France |
| Germany |
| Ireland |
| Italy |
| Mexico |

First 12 of 21 rows shown.

#### Q212 · Products Priced Above 50

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `products`.
- Concepts: WHERE · comparison operators · ORDER BY DESC.
- Learning goal: Numeric comparison and descending sort.
- Problem text: Return the id, name and unit price of products that cost more than 50, most expensive first; break price ties by product id.
- Grading: sortRequired true, orderBy unit_price DESC, product_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT product_id, product_name, unit_price
FROM products
WHERE unit_price > 50
ORDER BY unit_price DESC, product_id;
```

Verified result on the practice database: 7 rows, columns `product_id, product_name, unit_price`, result fingerprint `965729efbc85`.

| product_id | product_name | unit_price |
| --- | --- | --- |
| 38 | Côte de Blaye | 263.50 |
| 29 | Thüringer Rostbratwurst | 123.79 |
| 9 | Mishi Kobe Niku | 97.00 |
| 20 | Sir Rodney's Marmalade | 81.00 |
| 18 | Carnarvon Tigers | 62.50 |
| 59 | Raclette Courdavault | 55.00 |
| 51 | Manjimup Dried Apples | 53.00 |

#### Q213 · Mid-Priced Products

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `products`.
- Concepts: BETWEEN · inclusive bounds.
- Learning goal: BETWEEN includes both ends.
- Problem text: Return the id, name and price of products whose unit price is between 10 and 20 inclusive, cheapest first; break ties by product id.
- Grading: sortRequired true, orderBy unit_price, product_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT product_id, product_name, unit_price
FROM products
WHERE unit_price BETWEEN 10 AND 20
ORDER BY unit_price, product_id;
```

Verified result on the practice database: 29 rows, columns `product_id, product_name, unit_price`, result fingerprint `41dde816666e`.

| product_id | product_name | unit_price |
| --- | --- | --- |
| 3 | Aniseed Syrup | 10.00 |
| 21 | Sir Rodney's Scones | 10.00 |
| 74 | Longlife Tofu | 10.00 |
| 46 | Spegesild | 12.00 |
| 31 | Gorgonzola Telino | 12.50 |
| 68 | Scottish Longbreads | 12.50 |
| 48 | Chocolade | 12.75 |
| 77 | Original Frankfurter grüne Soße | 13.00 |
| 58 | Escargots de Bourgogne | 13.25 |
| 25 | NuNuCa Nuß-Nougat-Creme | 14.00 |
| 34 | Sasquatch Ale | 14.00 |
| 42 | Singaporean Hokkien Fried Mee | 14.00 |

First 12 of 29 rows shown.

#### Q214 · Customers In North America

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `customers`.
- Concepts: IN · multi-column ORDER BY.
- Learning goal: IN replaces a chain of ORs.
- Problem text: Return id, company name and country of customers in the USA, Canada or Mexico, ordered by country, then company name, then customer id.
- Grading: sortRequired true, orderBy country, company_name, customer_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT customer_id, company_name, country
FROM customers
WHERE country IN ('USA', 'Canada', 'Mexico')
ORDER BY country, company_name, customer_id;
```

Verified result on the practice database: 21 rows, columns `customer_id, company_name, country`, result fingerprint `8192fcccfbcb`.

| customer_id | company_name | country |
| --- | --- | --- |
| BOTTM | Bottom-Dollar Markets | Canada |
| LAUGB | Laughing Bacchus Wine Cellars | Canada |
| MEREP | Mère Paillarde | Canada |
| ANATR | Ana Trujillo Emparedados | Mexico |
| ANTON | Antonio Moreno Taquería | Mexico |
| CENTC | Centro comercial Moctezuma | Mexico |
| PERIC | Pericles Comidas clásicas | Mexico |
| TORTU | Tortuga Restaurante | Mexico |
| GREAL | Great Lakes Food Market | USA |
| HUNGC | Hungry Coyote Import Store | USA |
| LAZYK | Lazy K Kountry Store | USA |
| LETSS | Let's Stop N Shop | USA |

First 12 of 21 rows shown.

#### Q215 · Five Cheapest Products

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `products`.
- Concepts: ORDER BY · LIMIT · tie-break.
- Learning goal: LIMIT after ORDER BY; a tie-breaker makes the answer unique.
- Problem text: Return the id, name and price of the five cheapest products. If prices tie, the lower product id comes first.
- Grading: sortRequired true, orderBy unit_price, product_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT product_id, product_name, unit_price
FROM products
ORDER BY unit_price, product_id
LIMIT 5;
```

Verified result on the practice database: 5 rows, columns `product_id, product_name, unit_price`, result fingerprint `29fc131adff2`.

| product_id | product_name | unit_price |
| --- | --- | --- |
| 33 | Geitost | 2.50 |
| 24 | Guaraná Fantástica | 4.50 |
| 13 | Konbu | 6.00 |
| 52 | Filo Mix | 7.00 |
| 54 | Tourtière | 7.45 |

#### Q216 · Product Catalogue Page 2

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `products`.
- Concepts: LIMIT · OFFSET · pagination.
- Learning goal: Page through a sorted list with LIMIT and OFFSET.
- Problem text: The catalogue shows 10 products per page in product id order. Return the id and name of the products on page 2.
- Grading: sortRequired true, orderBy product_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT product_id, product_name
FROM products
ORDER BY product_id
LIMIT 10 OFFSET 10;
```

Verified result on the practice database: 10 rows, columns `product_id, product_name`, result fingerprint `b117c5472d7e`.

| product_id | product_name |
| --- | --- |
| 11 | Queso Cabrales |
| 12 | Queso Manchego La Pastora |
| 13 | Konbu |
| 14 | Tofu |
| 15 | Genen Shouyu |
| 16 | Pavlova |
| 17 | Alice Mutton |
| 18 | Carnarvon Tigers |
| 19 | Teatime Chocolate Biscuits |
| 20 | Sir Rodney's Marmalade |

#### Q217 · Companies Starting With A

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `customers`.
- Concepts: LIKE · wildcards.
- Learning goal: Pattern matching with LIKE and %.
- Problem text: Return the id and company name of customers whose company name starts with the letter A, alphabetically.
- Grading: sortRequired true, orderBy company_name, customer_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT customer_id, company_name
FROM customers
WHERE company_name LIKE 'A%'
ORDER BY company_name, customer_id;
```

Verified result on the practice database: 4 rows, columns `customer_id, company_name`, result fingerprint `5c5d33fc7bcf`.

| customer_id | company_name |
| --- | --- |
| ALFKI | Alfreds Futterkiste |
| ANATR | Ana Trujillo Emparedados |
| ANTON | Antonio Moreno Taquería |
| AROUT | Around the Horn |

#### Q218 · Orders Not Shipped Yet

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `orders`.
- Concepts: IS NULL · NULL is not a value.
- Learning goal: NULL is tested with IS NULL, never with = NULL.
- Problem text: Return the id, customer, order date and required date of orders that have no shipped date, oldest order first (ties by order id).
- Grading: sortRequired true, orderBy order_date, order_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT order_id, customer_id, order_date, required_date
FROM orders
WHERE shipped_date IS NULL
ORDER BY order_date, order_id;
```

Verified result on the practice database: 15 rows, columns `order_id, customer_id, order_date, required_date`, result fingerprint `93efd8562358`.

| order_id | customer_id | order_date | required_date |
| --- | --- | --- | --- |
| 10248 | ALFKI | 1996-01-01 | 1996-01-15 |
| 10332 | VINET | 1996-01-01 | 1996-01-15 |
| 10311 | RANCH | 1996-04-08 | 1996-04-22 |
| 10290 | LAZYK | 1996-07-15 | 1996-07-29 |
| 10269 | FOLKO | 1996-10-22 | 1996-11-05 |
| 10297 | MAISD | 1997-02-22 | 1997-03-08 |
| 10276 | GALED | 1997-05-01 | 1997-05-15 |
| 10255 | BOLID | 1997-08-08 | 1997-08-22 |
| 10339 | ALFKI | 1997-08-08 | 1997-08-22 |
| 10318 | SAVEA | 1997-11-15 | 1997-11-29 |
| 10262 | COMMI | 1998-03-15 | 1998-03-29 |
| 10346 | BOLID | 1998-03-15 | 1998-03-29 |

First 12 of 15 rows shown.

#### Q219 · Stock Value Of Active Products

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `products`.
- Concepts: computed column · alias · AND · boolean column.
- Learning goal: Compute a column, name it with AS, combine conditions with AND.
- Problem text: For products that are not discontinued and have stock, return the name, unit price, units in stock and stock_value (price times units), largest stock value first; break ties by product id.
- Grading: sortRequired true, orderBy stock_value DESC, product_id. Safety policy derived from the reference: `read-only`.
- Note: The tie-break column product_id is not selected; the grader compares columns and the order of the selected ones only.

```sql
SELECT product_name, unit_price, units_in_stock, unit_price * units_in_stock AS stock_value
FROM products
WHERE NOT discontinued AND units_in_stock > 0
ORDER BY stock_value DESC, product_id;
```

Verified result on the practice database: 69 rows, columns `product_name, unit_price, units_in_stock, stock_value`, result fingerprint `6d5dbde5b4c6`.

| product_name | unit_price | units_in_stock | stock_value |
| --- | --- | --- | --- |
| Côte de Blaye | 263.50 | 58 | 15283.00 |
| Raclette Courdavault | 55.00 | 79 | 4345.00 |
| Tarte au sucre | 49.30 | 82 | 4042.60 |
| Manjimup Dried Apples | 53.00 | 71 | 3763.00 |
| Vegie-spread | 43.90 | 83 | 3643.70 |
| Sir Rodney's Marmalade | 81.00 | 40 | 3240.00 |
| Gudbrandsdalsost | 36.00 | 89 | 3204.00 |
| Mozzarella di Giovanni | 34.80 | 92 | 3201.60 |
| Ipoh Coffee | 46.00 | 63 | 2898.00 |
| Gnocchi di nonna Alice | 38.00 | 76 | 2888.00 |
| Wimmers gute Semmelknödel | 33.25 | 84 | 2793.00 |
| Camembert Pierrot | 34.00 | 80 | 2720.00 |

First 12 of 69 rows shown.

#### Q220 · Employee Directory

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `employees`.
- Concepts: string concatenation · alias · ORDER BY date.
- Learning goal: Build a text value with || and sort by a date.
- Problem text: Return each employee's full_name (first name, a space, last name), title and hire date, earliest hire first.
- Grading: sortRequired true, orderBy hire_date. Safety policy derived from the reference: `read-only`.

```sql
SELECT first_name || ' ' || last_name AS full_name, title, hire_date
FROM employees
ORDER BY hire_date, employee_id;
```

Verified result on the practice database: 9 rows, columns `full_name, title, hire_date`, result fingerprint `3b65639c6533`.

| full_name | title | hire_date |
| --- | --- | --- |
| Janet Leverling | Sales Representative | 1992-04-01 |
| Nancy Davolio | Sales Representative | 1992-05-01 |
| Andrew Fuller | Vice President, Sales | 1992-08-14 |
| Margaret Peacock | Sales Representative | 1993-05-03 |
| Steven Buchanan | Sales Manager | 1993-10-17 |
| Michael Suyama | Sales Representative | 1993-10-17 |
| Robert King | Sales Representative | 1994-01-02 |
| Laura Callahan | Inside Sales Coordinator | 1994-03-05 |
| Anne Dodsworth | Sales Representative | 1994-11-15 |

#### Q221 · How Many Orders, How Many Shipped

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `orders`.
- Concepts: COUNT(*) · COUNT(column) · NULL.
- Learning goal: COUNT(*) counts rows; COUNT(column) skips NULLs.
- Problem text: Return one row with total_orders (all orders) and shipped_orders (orders that have a shipped date).
- Grading: sortRequired false (one row). Safety policy derived from the reference: `read-only`.

```sql
SELECT COUNT(*) AS total_orders, COUNT(shipped_date) AS shipped_orders
FROM orders;
```

Verified result on the practice database: 1 row, columns `total_orders, shipped_orders`, result fingerprint `9fc295655a8f`.

| total_orders | shipped_orders |
| --- | --- |
| 100 | 85 |

#### Q222 · Price Summary

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `products`.
- Concepts: MIN · MAX · AVG · ROUND.
- Learning goal: Aggregate a whole table into one row.
- Problem text: Return one row with products (how many), cheapest, dearest and average_price (rounded to 2 decimals) over all products.
- Grading: sortRequired false (one row). Safety policy derived from the reference: `read-only`.

```sql
SELECT COUNT(*) AS products, MIN(unit_price) AS cheapest, MAX(unit_price) AS dearest, ROUND(AVG(unit_price), 2) AS average_price
FROM products;
```

Verified result on the practice database: 1 row, columns `products, cheapest, dearest, average_price`, result fingerprint `220437886706`.

| products | cheapest | dearest | average_price |
| --- | --- | --- | --- |
| 77 | 2.50 | 263.50 | 28.87 |

#### Q223 · Heavy Freight Orders In 1997

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `orders`.
- Concepts: date range · AND · half-open interval.
- Learning goal: Filter a date range with >= and < instead of BETWEEN on a calendar year.
- Problem text: Return id, order date and freight of orders placed in 1997 whose freight is above 50, highest freight first (ties by order id).
- Grading: sortRequired true, orderBy freight DESC, order_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT order_id, order_date, freight
FROM orders
WHERE order_date >= DATE '1997-01-01' AND order_date < DATE '1998-01-01'
  AND freight > 50
ORDER BY freight DESC, order_id;
```

Verified result on the practice database: 20 rows, columns `order_id, order_date, freight`, result fingerprint `40d2bbdc80da`.

| order_id | order_date | freight |
| --- | --- | --- |
| 10324 | 1997-05-21 | 183.34 |
| 10276 | 1997-05-01 | 170.26 |
| 10312 | 1997-05-09 | 169.36 |
| 10252 | 1997-05-05 | 148.61 |
| 10279 | 1997-08-04 | 147.30 |
| 10288 | 1997-05-13 | 142.39 |
| 10309 | 1997-02-06 | 129.80 |
| 10339 | 1997-08-08 | 127.35 |
| 10285 | 1997-02-10 | 125.61 |
| 10303 | 1997-08-28 | 123.78 |
| 10330 | 1997-11-27 | 118.99 |
| 10345 | 1997-02-14 | 108.18 |

First 12 of 20 rows shown.

#### Q224 · Beverages And Condiments By Price

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `products`.
- Concepts: IN · ORDER BY two keys · DESC.
- Learning goal: Sort by two keys with different directions.
- Problem text: For categories 1 and 2, return category id, product name and price, ordered by category id and, inside a category, dearest first (ties by product id).
- Grading: sortRequired true, orderBy category_id, unit_price DESC. Safety policy derived from the reference: `read-only`.
- Note: product_id is the last tie-breaker and is not selected; the problem text names it, so the order is unique.

```sql
SELECT category_id, product_name, unit_price
FROM products
WHERE category_id IN (1, 2)
ORDER BY category_id, unit_price DESC, product_id;
```

Verified result on the practice database: 24 rows, columns `category_id, product_name, unit_price`, result fingerprint `a5045a8fc944`.

| category_id | product_name | unit_price |
| --- | --- | --- |
| 1 | Côte de Blaye | 263.50 |
| 1 | Ipoh Coffee | 46.00 |
| 1 | Chang | 19.00 |
| 1 | Chai | 18.00 |
| 1 | Steeleye Stout | 18.00 |
| 1 | Chartreuse verte | 18.00 |
| 1 | Lakkalikööri | 18.00 |
| 1 | Outback Lager | 15.00 |
| 1 | Sasquatch Ale | 14.00 |
| 1 | Laughing Lumberjack Lager | 14.00 |
| 1 | Rhönbräu Klosterbier | 7.75 |
| 1 | Guaraná Fantástica | 4.50 |

First 12 of 24 rows shown.

## Gap-filling questions (19)

| Q | Title | Level | Rows | Policy |
| --- | --- | --- | --- | --- |
| Q225 | Orders Per Year With A Grand Total | Medium | 4 | read-only |
| Q226 | Category And Year Subtotals | Hard | 33 | read-only |
| Q227 | Orders By Employee And By Shipper In One Result | Hard | 13 | read-only |
| Q228 | Category By Year Cross-Totals | Hard | 12 | read-only |
| Q229 | Latest Order Of Each Customer | Medium | 89 | read-only |
| Q230 | Most Expensive Product In Each Category | Medium | 8 | read-only |
| Q231 | First Order Handled By Each Employee | Medium | 8 | read-only |
| Q232 | Orders In The Last Seven Days (RANGE Frame) | Hard | 100 | read-only |
| Q233 | Running Freight: ROWS Versus RANGE | Hard | 100 | read-only |
| Q234 | Days Since A Customer's Previous Order | Medium | 100 | read-only |
| Q235 | Orders Not Handled By Employee 6 | Medium | 78 | read-only |
| Q236 | Largest Order Quantities, Ties Included | Medium | 4 | read-only |
| Q237 | Order Page 3 With OFFSET And FETCH | Easy | 10 | read-only |
| Q238 | Two Dearest Products Per Category With LATERAL | Hard | 16 | read-only |
| Q239 | Products As JSONB Documents | Medium | 3 | read-only |
| Q240 | Find Discontinued Products Inside A JSONB Document | Hard | 8 | read-only |
| Q241 | Supplier Products As A JSONB Array | Hard | 3 | read-only |
| Q242 | A Reusable Report As A View | Medium | 8 | own-tables |
| Q243 | Average Freight Of This And The Previous Order Date (GROUPS Frame) | Hard | 9 | read-only |

#### Q225 · Orders Per Year With A Grand Total

- Difficulty Medium. Topic folder `02_GroupBy_Having`. Tables: `orders`.
- Concepts: ROLLUP · EXTRACT.
- Learning goal: ROLLUP adds a grand-total row; the total row has NULL in the grouped column.
- Problem text: Return the number of orders per order year, plus one extra row with the total over all years. Show the year as an integer column order_year (NULL on the total row) and order_count. Years ascending, total last.
- Grading: sortRequired true, orderBy order_year. Safety policy derived from the reference: `read-only`.
- Note: ORDER BY ... NULLS LAST is part of the answer; ascending order already puts NULL last in PostgreSQL.

```sql
SELECT EXTRACT(YEAR FROM order_date)::int AS order_year, COUNT(*) AS order_count
FROM orders
GROUP BY ROLLUP (EXTRACT(YEAR FROM order_date)::int)
ORDER BY order_year NULLS LAST;
```

Verified result on the practice database: 4 rows, columns `order_year, order_count`, result fingerprint `fc5e958bceca`.

| order_year | order_count |
| --- | --- |
| 1996 | 34 |
| 1997 | 33 |
| 1998 | 33 |
| NULL | 100 |

#### Q226 · Category And Year Subtotals

- Difficulty Hard. Topic folder `02_GroupBy_Having`. Tables: `order_details`, `orders`, `products`, `categories`.
- Concepts: ROLLUP · GROUPING() · CASE · CTE.
- Learning goal: ROLLUP with two levels; GROUPING() tells a subtotal NULL from a real NULL.
- Problem text: Sum the quantity sold (units_sold) per product category and order year, with a subtotal row per category and a grand total row. Return category (the category name, the text 'ALL CATEGORIES' on the grand total), year (the year as text, the text 'subtotal' on a category subtotal row) and units_sold. Order by category name (grand total last), then year (subtotal last).
- Grading: sortRequired true, no orderBy (the ORDER BY is on expressions; the whole row order is compared). Safety policy derived from the reference: `read-only`.
- Note: The ORDER BY uses expressions, not output columns, so the grader's orderBy cannot name them: store sortRequired true and no orderBy (the whole result order is compared). Every category sold in every year, so the subtotals are not degenerate.

```sql
WITH lines AS (
  SELECT c.category_name, EXTRACT(YEAR FROM o.order_date)::int AS order_year, d.quantity
  FROM order_details d
  JOIN orders o ON o.order_id = d.order_id
  JOIN products p ON p.product_id = d.product_id
  JOIN categories c ON c.category_id = p.category_id
)
SELECT CASE WHEN GROUPING(category_name) = 1 THEN 'ALL CATEGORIES' ELSE category_name END AS category,
       CASE WHEN GROUPING(order_year) = 1 THEN 'subtotal' ELSE order_year::text END AS year,
       SUM(quantity) AS units_sold
FROM lines
GROUP BY ROLLUP (category_name, order_year)
ORDER BY GROUPING(category_name), category_name, GROUPING(order_year), order_year;
```

Verified result on the practice database: 33 rows, columns `category, year, units_sold`, result fingerprint `a0c8520420df`.

| category | year | units_sold |
| --- | --- | --- |
| Beverages | 1996 | 214 |
| Beverages | 1997 | 310 |
| Beverages | 1998 | 300 |
| Beverages | subtotal | 824 |
| Condiments | 1996 | 312 |
| Condiments | 1997 | 265 |
| Condiments | 1998 | 194 |
| Condiments | subtotal | 771 |
| Confections | 1996 | 294 |
| Confections | 1997 | 260 |
| Confections | 1998 | 299 |
| Confections | subtotal | 853 |

First 12 of 33 rows shown.

#### Q227 · Orders By Employee And By Shipper In One Result

- Difficulty Hard. Topic folder `02_GroupBy_Having`. Tables: `orders`.
- Concepts: GROUPING SETS · GROUPING() · UNION ALL alternative.
- Learning goal: One scan, several independent groupings.
- Problem text: In a single query return the order count per employee, per shipper (ship_via) and overall. Columns: grouping_level ('employee', 'shipper' or 'all'), key (the employee id or shipper id as text, NULL for the overall row) and order_count. Order: employee rows by id (the order with no employee last), then shipper rows by id, then the overall row.
- Grading: sortRequired true, no orderBy (the ORDER BY is on expressions; the whole row order is compared). Safety policy derived from the reference: `read-only`.
- Note: One order has employee_id NULL: with GROUPING SETS it forms its own employee row whose key is NULL. The expected result has that row; it is the point of the question (GROUPING tells it apart from the total).

```sql
SELECT CASE WHEN GROUPING(employee_id) = 0 THEN 'employee' WHEN GROUPING(ship_via) = 0 THEN 'shipper' ELSE 'all' END AS grouping_level,
       COALESCE(employee_id, ship_via)::text AS key,
       COUNT(*) AS order_count
FROM orders
GROUP BY GROUPING SETS ((employee_id), (ship_via), ())
ORDER BY GROUPING(employee_id), GROUPING(ship_via), COALESCE(employee_id, ship_via) NULLS LAST;
```

Verified result on the practice database: 13 rows, columns `grouping_level, key, order_count`, result fingerprint `ffcab37941a5`.

| grouping_level | key | order_count |
| --- | --- | --- |
| employee | 1 | 11 |
| employee | 2 | 11 |
| employee | 3 | 11 |
| employee | 4 | 11 |
| employee | 6 | 22 |
| employee | 7 | 11 |
| employee | 8 | 11 |
| employee | 9 | 11 |
| employee | NULL | 1 |
| shipper | 1 | 34 |
| shipper | 2 | 33 |
| shipper | 3 | 33 |

First 12 of 13 rows shown.

#### Q228 · Category By Year Cross-Totals

- Difficulty Hard. Topic folder `02_GroupBy_Having`. Tables: `order_details`, `orders`, `products`, `categories`.
- Concepts: CUBE · GROUPING() · CTE.
- Learning goal: CUBE produces every combination of the grouped columns, including each single-column total.
- Problem text: For the categories Beverages and Condiments, sum the quantity sold (units_sold) for every combination of category and order year, plus the total per category, the total per year and a grand total. Show a rolled-up value as the text 'All' in columns category and year. Order by category (All last), then year (All last).
- Grading: sortRequired true, no orderBy (the ORDER BY is on expressions; the whole row order is compared). Safety policy derived from the reference: `read-only`.
- Note: Expression ORDER BY: store sortRequired true and no orderBy. 2 categories x 3 years + 2 category totals + 3 year totals + 1 grand total = 12 rows.

```sql
WITH lines AS (
  SELECT c.category_name, EXTRACT(YEAR FROM o.order_date)::int AS order_year, d.quantity
  FROM order_details d
  JOIN orders o ON o.order_id = d.order_id
  JOIN products p ON p.product_id = d.product_id
  JOIN categories c ON c.category_id = p.category_id
  WHERE c.category_name IN ('Beverages', 'Condiments')
)
SELECT CASE WHEN GROUPING(category_name) = 1 THEN 'All' ELSE category_name END AS category,
       CASE WHEN GROUPING(order_year) = 1 THEN 'All' ELSE order_year::text END AS year,
       SUM(quantity) AS units_sold
FROM lines
GROUP BY CUBE (category_name, order_year)
ORDER BY GROUPING(category_name), category_name, GROUPING(order_year), order_year;
```

Verified result on the practice database: 12 rows, columns `category, year, units_sold`, result fingerprint `140b29bf5895`.

| category | year | units_sold |
| --- | --- | --- |
| Beverages | 1996 | 214 |
| Beverages | 1997 | 310 |
| Beverages | 1998 | 300 |
| Beverages | All | 824 |
| Condiments | 1996 | 312 |
| Condiments | 1997 | 265 |
| Condiments | 1998 | 194 |
| Condiments | All | 771 |
| All | 1996 | 526 |
| All | 1997 | 575 |
| All | 1998 | 494 |
| All | All | 1595 |

#### Q229 · Latest Order Of Each Customer

- Difficulty Medium. Topic folder `13_Date_Time`. Tables: `orders`.
- Concepts: DISTINCT ON · ORDER BY tie-break.
- Learning goal: DISTINCT ON keeps the first row of each group as defined by ORDER BY.
- Problem text: For each customer who has orders, return the customer id, the id of the most recent order and its order date. If a customer has two orders on the latest date, take the higher order id. Order by customer id.
- Grading: sortRequired true, orderBy customer_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date
FROM orders
ORDER BY customer_id, order_date DESC, order_id DESC;
```

Verified result on the practice database: 89 rows, columns `customer_id, order_id, order_date`, result fingerprint `7159f5f93f5e`.

| customer_id | order_id | order_date |
| --- | --- | --- |
| ALFKI | 10339 | 1997-08-08 |
| ANATR | 10340 | 1998-09-09 |
| ANTON | 10250 | 1998-03-03 |
| AROUT | 10342 | 1997-11-11 |
| BERGS | 10343 | 1998-12-12 |
| BLAUS | 10253 | 1998-06-06 |
| BLONP | 10345 | 1997-02-14 |
| BOLID | 10346 | 1998-03-15 |
| BONAP | 10256 | 1998-09-09 |
| BOTTM | 10257 | 1996-10-10 |
| BSBEV | 10258 | 1997-11-11 |
| CACTU | 10259 | 1998-12-12 |

First 12 of 89 rows shown.

#### Q230 · Most Expensive Product In Each Category

- Difficulty Medium. Topic folder `03_Category_Product_Analytics`. Tables: `products`, `categories`.
- Concepts: DISTINCT ON · JOIN.
- Learning goal: DISTINCT ON as the short form of the top-1-per-group pattern.
- Problem text: For every category return the category name, the name and the price of its most expensive product (the lower product id wins a price tie). Order by category name.
- Grading: sortRequired true, orderBy category_name. Safety policy derived from the reference: `read-only`.
- Note: Output order follows category_id, which equals alphabetical category_name order on this dataset (checked in the result below). If the owner prefers independence from that, ORDER BY the DISTINCT ON key only.

```sql
SELECT DISTINCT ON (c.category_id) c.category_name, p.product_name, p.unit_price
FROM categories c
JOIN products p ON p.category_id = c.category_id
ORDER BY c.category_id, p.unit_price DESC, p.product_id;
```

Verified result on the practice database: 8 rows, columns `category_name, product_name, unit_price`, result fingerprint `3738a4a507a1`.

| category_name | product_name | unit_price |
| --- | --- | --- |
| Beverages | Côte de Blaye | 263.50 |
| Condiments | Vegie-spread | 43.90 |
| Confections | Sir Rodney's Marmalade | 81.00 |
| Dairy Products | Raclette Courdavault | 55.00 |
| Grains/Cereals | Gnocchi di nonna Alice | 38.00 |
| Meat/Poultry | Thüringer Rostbratwurst | 123.79 |
| Produce | Manjimup Dried Apples | 53.00 |
| Seafood | Carnarvon Tigers | 62.50 |

#### Q231 · First Order Handled By Each Employee

- Difficulty Medium. Topic folder `13_Date_Time`. Tables: `orders`, `employees`.
- Concepts: DISTINCT ON · JOIN · date ordering.
- Learning goal: DISTINCT ON with ascending dates.
- Problem text: For each employee return the employee id, last name, the id and the date of the first order they handled (earliest date, lower order id on a tie). Order by employee id.
- Grading: sortRequired true, orderBy employee_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT DISTINCT ON (e.employee_id) e.employee_id, e.last_name, o.order_id, o.order_date
FROM employees e
JOIN orders o ON o.employee_id = e.employee_id
ORDER BY e.employee_id, o.order_date, o.order_id;
```

Verified result on the practice database: 8 rows, columns `employee_id, last_name, order_id, order_date`, result fingerprint `7ffe4175b7ab`.

| employee_id | last_name | order_id | order_date |
| --- | --- | --- | --- |
| 1 | Davolio | 10248 | 1996-01-01 |
| 2 | Fuller | 10249 | 1997-02-02 |
| 3 | Leverling | 10250 | 1998-03-03 |
| 4 | Peacock | 10332 | 1996-01-01 |
| 6 | Suyama | 10333 | 1997-02-02 |
| 7 | King | 10308 | 1996-01-05 |
| 8 | Callahan | 10309 | 1997-02-06 |
| 9 | Dodsworth | 10310 | 1998-03-07 |

#### Q232 · Orders In The Last Seven Days (RANGE Frame)

- Difficulty Hard. Topic folder `12_Window_Functions`. Tables: `orders`.
- Concepts: window frame · RANGE · INTERVAL offset.
- Learning goal: A RANGE frame is measured in values of the ORDER BY column, not in rows.
- Problem text: For every order return the order id, the order date and orders_last_7_days: how many orders (this one included) have an order date within the 6 days before this order's date up to and including it. Order by order id.
- Grading: sortRequired true, orderBy order_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT order_id, order_date,
       COUNT(*) OVER (ORDER BY order_date RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW) AS orders_last_7_days
FROM orders
ORDER BY order_id;
```

Verified result on the practice database: 100 rows, columns `order_id, order_date, orders_last_7_days`, result fingerprint `6b67737e96c9`.

| order_id | order_date | orders_last_7_days |
| --- | --- | --- |
| 10248 | 1996-01-01 | 2 |
| 10249 | 1997-02-02 | 2 |
| 10250 | 1998-03-03 | 2 |
| 10251 | 1996-04-04 | 2 |
| 10252 | 1997-05-05 | 3 |
| 10253 | 1998-06-06 | 3 |
| 10254 | 1996-07-07 | 3 |
| 10255 | 1997-08-08 | 3 |
| 10256 | 1998-09-09 | 3 |
| 10257 | 1996-10-10 | 3 |
| 10258 | 1997-11-11 | 3 |
| 10259 | 1998-12-12 | 3 |

First 12 of 100 rows shown.

#### Q233 · Running Freight: ROWS Versus RANGE

- Difficulty Hard. Topic folder `12_Window_Functions`. Tables: `orders`.
- Concepts: ROWS · RANGE · peers · default frame.
- Learning goal: Orders on the same date are peers: a RANGE frame includes all of them, a ROWS frame stops at the current row.
- Problem text: For each order return the order id, the order date, rows_running (running sum of freight with ROWS UNBOUNDED PRECEDING, in order of date then order id) and range_running (running sum of freight over the same ordering by order_date only with RANGE UNBOUNDED PRECEDING). Order by order date then order id.
- Grading: sortRequired true, orderBy order_date, order_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT order_id, order_date,
       SUM(freight) OVER (ORDER BY order_date, order_id ROWS UNBOUNDED PRECEDING) AS rows_running,
       SUM(freight) OVER (ORDER BY order_date RANGE UNBOUNDED PRECEDING) AS range_running
FROM orders
ORDER BY order_date, order_id;
```

Verified result on the practice database: 100 rows, columns `order_id, order_date, rows_running, range_running`, result fingerprint `c6e2b408be79`.

| order_id | order_date | rows_running | range_running |
| --- | --- | --- | --- |
| 10248 | 1996-01-01 | 129.69 | 212.57 |
| 10332 | 1996-01-01 | 212.57 | 212.57 |
| 10308 | 1996-01-05 | 410.53 | 410.53 |
| 10284 | 1996-01-09 | 577.26 | 577.26 |
| 10260 | 1996-01-13 | 587.43 | 786.67 |
| 10344 | 1996-01-13 | 786.67 | 786.67 |
| 10320 | 1996-01-17 | 962.56 | 962.56 |
| 10296 | 1996-01-21 | 1091.52 | 1091.52 |
| 10272 | 1996-01-25 | 1283.18 | 1283.18 |
| 10251 | 1996-04-04 | 1331.71 | 1436.07 |
| 10335 | 1996-04-04 | 1436.07 | 1436.07 |
| 10311 | 1996-04-08 | 1574.57 | 1574.57 |

First 12 of 100 rows shown.

#### Q234 · Days Since A Customer's Previous Order

- Difficulty Medium. Topic folder `12_Window_Functions`. Tables: `orders`.
- Concepts: LAG · PARTITION BY · date subtraction.
- Learning goal: LAG looks at the previous row of the partition; the first row has NULL.
- Problem text: For each order return the customer id, the order id, the order date and days_since_previous: the number of days since the same customer's previous order (NULL for a customer's first order). Order by customer id, then order date, then order id.
- Grading: sortRequired true, orderBy customer_id, order_date, order_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT customer_id, order_id, order_date,
       order_date - LAG(order_date) OVER (PARTITION BY customer_id ORDER BY order_date, order_id) AS days_since_previous
FROM orders
ORDER BY customer_id, order_date, order_id;
```

Verified result on the practice database: 100 rows, columns `customer_id, order_id, order_date, days_since_previous`, result fingerprint `119b43685e71`.

| customer_id | order_id | order_date | days_since_previous |
| --- | --- | --- | --- |
| ALFKI | 10248 | 1996-01-01 | NULL |
| ALFKI | 10339 | 1997-08-08 | 585 |
| ANATR | 10249 | 1997-02-02 | NULL |
| ANATR | 10340 | 1998-09-09 | 584 |
| ANTON | 10341 | 1996-10-10 | NULL |
| ANTON | 10250 | 1998-03-03 | 509 |
| AROUT | 10251 | 1996-04-04 | NULL |
| AROUT | 10342 | 1997-11-11 | 586 |
| BERGS | 10252 | 1997-05-05 | NULL |
| BERGS | 10343 | 1998-12-12 | 586 |
| BLAUS | 10344 | 1996-01-13 | NULL |
| BLAUS | 10253 | 1998-06-06 | 875 |

First 12 of 100 rows shown.

#### Q235 · Orders Not Handled By Employee 6

- Difficulty Medium. Topic folder `15_CASE_Conditional`. Tables: `orders`.
- Concepts: IS DISTINCT FROM · NULL-safe comparison · three-valued logic.
- Learning goal: <> drops rows where the column is NULL; IS DISTINCT FROM treats NULL as a value.
- Problem text: Return the id and employee id of every order that was not handled by employee 6, including the order that has no employee recorded. Order by order id.
- Grading: sortRequired true, orderBy order_id. Safety policy derived from the reference: `read-only`.
- Note: Result has one more row than WHERE employee_id <> 6 (the order with NULL employee_id): record both counts in the explanation.

```sql
SELECT order_id, employee_id
FROM orders
WHERE employee_id IS DISTINCT FROM 6
ORDER BY order_id;
```

Verified result on the practice database: 78 rows, columns `order_id, employee_id`, result fingerprint `6f34cab66d5c`.

| order_id | employee_id |
| --- | --- |
| 10248 | 1 |
| 10249 | 2 |
| 10250 | 3 |
| 10251 | 4 |
| 10254 | 7 |
| 10255 | 8 |
| 10256 | 9 |
| 10257 | 1 |
| 10258 | 2 |
| 10259 | 3 |
| 10260 | 4 |
| 10263 | 7 |

First 12 of 78 rows shown.

#### Q236 · Largest Order Quantities, Ties Included

- Difficulty Medium. Topic folder `00_Basics_Select_Filter`. Tables: `order_details`.
- Concepts: FETCH FIRST · WITH TIES.
- Learning goal: FETCH FIRST n ROWS WITH TIES returns every row that ties with the last one, so asking for 3 can return more than 3.
- Problem text: Return the order id, product id and quantity of the order lines with the three largest quantities; if several lines share the third-largest quantity, return all of them. Sort by quantity, largest first; the order of tied lines does not matter.
- Grading: sortRequired true, orderBy quantity DESC. Safety policy derived from the reference: `read-only`.
- Note: The only ORDER BY key must be quantity: WITH TIES compares all ORDER BY keys, so adding order_id as a tie-breaker would remove the ties. The grader's orderBy handling accepts any order among rows tied on quantity.

```sql
SELECT order_id, product_id, quantity
FROM order_details
ORDER BY quantity DESC
FETCH FIRST 3 ROWS WITH TIES;
```

Verified result on the practice database: 4 rows, columns `order_id, product_id, quantity`, result fingerprint `9b9a7eb04524`.

| order_id | product_id | quantity |
| --- | --- | --- |
| 10318 | 8 | 40 |
| 10279 | 39 | 40 |
| 10319 | 2 | 40 |
| 10278 | 45 | 40 |

#### Q237 · Order Page 3 With OFFSET And FETCH

- Difficulty Easy. Topic folder `00_Basics_Select_Filter`. Tables: `orders`.
- Concepts: OFFSET · FETCH FIRST ROWS ONLY · standard SQL pagination.
- Learning goal: The standard-SQL spelling of LIMIT/OFFSET.
- Problem text: Orders are shown 10 per page, ordered by order id. Return the id, customer and date of the orders on page 3 using OFFSET and FETCH FIRST.
- Grading: sortRequired true, orderBy order_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT order_id, customer_id, order_date
FROM orders
ORDER BY order_id
OFFSET 20 ROWS
FETCH FIRST 10 ROWS ONLY;
```

Verified result on the practice database: 10 rows, columns `order_id, customer_id, order_date`, result fingerprint `cc2447431664`.

| order_id | customer_id | order_date |
| --- | --- | --- |
| 10268 | FAMIA | 1998-09-21 |
| 10269 | FOLKO | 1996-10-22 |
| 10270 | FOLIG | 1997-11-23 |
| 10271 | FOLKO | 1998-12-24 |
| 10272 | FRANK | 1996-01-25 |
| 10273 | FRANR | 1997-02-26 |
| 10274 | FRANS | 1998-03-27 |
| 10275 | FURIB | 1996-04-28 |
| 10276 | GALED | 1997-05-01 |
| 10277 | GODOS | 1998-06-02 |

#### Q238 · Two Dearest Products Per Category With LATERAL

- Difficulty Hard. Topic folder `04_Correlated_Subqueries`. Tables: `categories`, `products`.
- Concepts: LATERAL · top-N per group · LIMIT inside a subquery.
- Learning goal: LATERAL lets a subquery refer to the row on its left, so LIMIT works per group.
- Problem text: For each category return the category name and its two most expensive products (name and price; the lower product id wins a price tie). Order by category name, then price descending, then product name.
- Grading: sortRequired true, orderBy category_name, unit_price DESC, product_name. Safety policy derived from the reference: `read-only`.

```sql
SELECT c.category_name, t.product_name, t.unit_price
FROM categories c
CROSS JOIN LATERAL (
  SELECT p.product_name, p.unit_price
  FROM products p
  WHERE p.category_id = c.category_id
  ORDER BY p.unit_price DESC, p.product_id
  LIMIT 2
) t
ORDER BY c.category_name, t.unit_price DESC, t.product_name;
```

Verified result on the practice database: 16 rows, columns `category_name, product_name, unit_price`, result fingerprint `3b64b2719396`.

| category_name | product_name | unit_price |
| --- | --- | --- |
| Beverages | Côte de Blaye | 263.50 |
| Beverages | Ipoh Coffee | 46.00 |
| Condiments | Vegie-spread | 43.90 |
| Condiments | Northwoods Cranberry Sauce | 40.00 |
| Confections | Sir Rodney's Marmalade | 81.00 |
| Confections | Tarte au sucre | 49.30 |
| Dairy Products | Raclette Courdavault | 55.00 |
| Dairy Products | Queso Manchego La Pastora | 38.00 |
| Grains/Cereals | Gnocchi di nonna Alice | 38.00 |
| Grains/Cereals | Wimmers gute Semmelknödel | 33.25 |
| Meat/Poultry | Thüringer Rostbratwurst | 123.79 |
| Meat/Poultry | Mishi Kobe Niku | 97.00 |

First 12 of 16 rows shown.

#### Q239 · Products As JSONB Documents

- Difficulty Medium. Topic folder `17_JSONB`. Tables: `products`.
- Concepts: jsonb_build_object · JSONB value.
- Learning goal: Build a JSONB document from columns. jsonb sorts keys, so the output is stable.
- Problem text: For products 1 to 3 return product_id and doc, a JSONB object with the keys name (the product name), price (the unit price) and in_stock (units in stock). Order by product id.
- Grading: sortRequired true, orderBy product_id. Safety policy derived from the reference: `read-only`.
- Note: The grader compares object values as JSON text. Key order inside jsonb is canonical (shorter keys first, then bytewise), so the learner's key order does not matter.

```sql
SELECT product_id,
       jsonb_build_object('name', product_name, 'price', unit_price, 'in_stock', units_in_stock) AS doc
FROM products
WHERE product_id <= 3
ORDER BY product_id;
```

Verified result on the practice database: 3 rows, columns `product_id, doc`, result fingerprint `b8e637b05d17`.

| product_id | doc |
| --- | --- |
| 1 | {"name":"Chai","price":18,"in_stock":21} |
| 2 | {"name":"Chang","price":19,"in_stock":22} |
| 3 | {"name":"Aniseed Syrup","price":10,"in_stock":23} |

#### Q240 · Find Discontinued Products Inside A JSONB Document

- Difficulty Hard. Topic folder `17_JSONB`. Tables: `products`.
- Concepts: to_jsonb · @> containment · ->> extraction.
- Learning goal: Convert a row to JSONB, test containment with @> and pull a field out as text with ->>.
- Problem text: Convert each product row to JSONB with to_jsonb(p). Return product_id, product_name and the price as text (price_text, taken from the JSONB document with ->>) for products whose document contains {"discontinued": true}. Order by product id.
- Grading: sortRequired true, orderBy product_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT p.product_id, p.product_name, to_jsonb(p) ->> 'unit_price' AS price_text
FROM products p
WHERE to_jsonb(p) @> '{"discontinued": true}'
ORDER BY p.product_id;
```

Verified result on the practice database: 8 rows, columns `product_id, product_name, price_text`, result fingerprint `71d5f90d3ca7`.

| product_id | product_name | price_text |
| --- | --- | --- |
| 5 | Chef Anton's Gumbo Mix | 21.35 |
| 9 | Mishi Kobe Niku | 97.00 |
| 17 | Alice Mutton | 39.00 |
| 24 | Guaraná Fantástica | 4.50 |
| 28 | Rössle Sauerkraut | 45.60 |
| 29 | Thüringer Rostbratwurst | 123.79 |
| 42 | Singaporean Hokkien Fried Mee | 14.00 |
| 53 | Perth Pasties | 32.80 |

#### Q241 · Supplier Products As A JSONB Array

- Difficulty Hard. Topic folder `17_JSONB`. Tables: `products`, `suppliers`.
- Concepts: jsonb_agg · ORDER BY inside an aggregate · jsonb_array_length.
- Learning goal: Aggregate rows into a JSONB array and measure it.
- Problem text: For suppliers 1 to 3 return the supplier id, the company name, product_names (a JSONB array of the supplier's product names in alphabetical order) and product_count (the length of that array). Order by supplier id.
- Grading: sortRequired true, orderBy supplier_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT s.supplier_id, s.company_name,
       jsonb_agg(p.product_name ORDER BY p.product_name) AS product_names,
       jsonb_array_length(jsonb_agg(p.product_name)) AS product_count
FROM suppliers s
JOIN products p ON p.supplier_id = s.supplier_id
WHERE s.supplier_id <= 3
GROUP BY s.supplier_id, s.company_name
ORDER BY s.supplier_id;
```

Verified result on the practice database: 3 rows, columns `supplier_id, company_name, product_names, product_count`, result fingerprint `fe2e57f6e30d`.

| supplier_id | company_name | product_names | product_count |
| --- | --- | --- | --- |
| 1 | Exotic Liquids | ["Chai","Nord-Ost Matjeshering","Raclette Courdavault"] | 3 |
| 2 | New Orleans Cajun Delights | ["Camembert Pierrot","Chang","Gorgonzola Telino"] | 3 |
| 3 | Grandma Kelly's Homestead | ["Aniseed Syrup","Mascarpone Fabioli","Sirop d'érable"] | 3 |

#### Q242 · A Reusable Report As A View

- Difficulty Medium. Topic folder `16_DML_DDL`. Tables: `products`, `categories`.
- Concepts: CREATE VIEW · query a view.
- Learning goal: A view stores a query; selecting from it runs that query.
- Problem text: Create a view named category_price_summary with category_name, product_count and average_price (rounded to 2 decimals) per category. Then select all of its rows ordered by category name.
- Grading: sortRequired true, orderBy category_name. Safety policy derived from the reference: `own-tables`.
- Note: Needs the own-tables policy level (CREATE VIEW in the same script). The policy deriver decides this from the reference; it is recorded in the table of the brief.

```sql
CREATE VIEW category_price_summary AS
SELECT c.category_name, COUNT(*) AS product_count, ROUND(AVG(p.unit_price), 2) AS average_price
FROM categories c
JOIN products p ON p.category_id = c.category_id
GROUP BY c.category_name;

SELECT category_name, product_count, average_price
FROM category_price_summary
ORDER BY category_name;
```

Verified result on the practice database: 8 rows, columns `category_name, product_count, average_price`, result fingerprint `76b42d2b35d9`.

| category_name | product_count | average_price |
| --- | --- | --- |
| Beverages | 12 | 37.98 |
| Condiments | 12 | 23.06 |
| Confections | 13 | 25.16 |
| Dairy Products | 10 | 28.73 |
| Grains/Cereals | 7 | 20.25 |
| Meat/Poultry | 6 | 54.01 |
| Produce | 5 | 32.37 |
| Seafood | 12 | 20.68 |

#### Q243 · Average Freight Of This And The Previous Order Date (GROUPS Frame)

- Difficulty Hard. Topic folder `12_Window_Functions`. Tables: `orders`.
- Concepts: GROUPS frame · peer groups.
- Learning goal: GROUPS counts whole peer groups (all orders of one date) instead of rows.
- Problem text: For orders placed in February 1997 return the order id, the order date and avg_freight: the average freight of all orders on this order's date and on the previous order date that exists in the data (GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW over order_date), rounded to 2 decimals. Compute the window over all orders and filter to February 1997 afterwards. Order by order date, then order id.
- Grading: sortRequired true, orderBy order_date, order_id. Safety policy derived from the reference: `read-only`.

```sql
SELECT order_id, order_date, avg_freight
FROM (
  SELECT order_id, order_date,
         ROUND(AVG(freight) OVER (ORDER BY order_date GROUPS BETWEEN 1 PRECEDING AND CURRENT ROW), 2) AS avg_freight
  FROM orders
) w
WHERE order_date >= DATE '1997-02-01' AND order_date < DATE '1997-03-01'
ORDER BY order_date, order_id;
```

Verified result on the practice database: 9 rows, columns `order_id, order_date, avg_freight`, result fingerprint `4206591999a6`.

| order_id | order_date | avg_freight |
| --- | --- | --- |
| 10249 | 1997-02-02 | 37.96 |
| 10333 | 1997-02-02 | 37.96 |
| 10309 | 1997-02-06 | 62.48 |
| 10285 | 1997-02-10 | 127.71 |
| 10261 | 1997-02-14 | 92.52 |
| 10345 | 1997-02-14 | 92.52 |
| 10321 | 1997-02-18 | 72.77 |
| 10297 | 1997-02-22 | 71.25 |
| 10273 | 1997-02-26 | 73.39 |
