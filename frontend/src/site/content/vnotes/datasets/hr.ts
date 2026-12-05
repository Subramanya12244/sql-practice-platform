/** HR & Employees dataset note: authored narrative (Agent B). Numbers are checked in src/test/vnotesDatasets.test.ts. */
import type { DatasetContent } from "../../../lib/vnotes/datasets/types";

export const HR_CONTENT: DatasetContent = {
  id: "hr",
  summary: "A 200-person company with a four-level reporting chain, salary history and performance reviews: the dataset for hierarchies, pay analysis and HR reporting.",
  intro: [
    "An organisation chart in six tables. **Employees** hold a **job** in a **department** at a **location**, report to a manager who is also an employee, and accumulate **salary changes** and **performance reviews** over time.",
    "It is built to make people questions tricky in realistic ways: a CEO and a contractor without managers, a department with nobody in it, terminated staff, duplicate names and ratings still in progress.",
  ],
  context: {
    business: [
      "HR and finance teams use data like this for headcount and payroll reporting, pay-equity checks, span-of-control reviews, attrition and performance calibration.",
    ],
    technical: [
      "`employees.manager_id` references `employees.employee_id`: a self-referencing tree (CEO, directors, managers, staff).",
      "`performance_reviews` references `employees` twice: `employee_id` (who is reviewed) and `reviewer_id` (who reviews).",
      "History tables: `salary_history` has one row per pay change with `old_salary` and `new_salary`; hire rows have no old salary.",
      "Soft status: leavers stay in `employees` with `is_active = FALSE` and a `termination_date`.",
    ],
  },
  purpose: [
    "Practise self-joins and recursive CTEs on a real hierarchy, not a toy two-level one.",
    "Compare each row with its group (department averages, salary bands) using correlated subqueries and window functions.",
    "Decide what to do with inactive employees, NULL departments and unrated reviews before you aggregate.",
    "Work with change history: raises, promotions and demotions over time.",
  ],
  tables: {
    locations: { role: "Offices in eight cities across five countries.", grain: "one office." },
    departments: { role: "Ten departments with a location and an annual budget.", grain: "one department." },
    jobs: { role: "Job titles with the allowed salary band (`min_salary`, `max_salary`).", grain: "one job title." },
    employees: { role: "Everyone who works or worked here: job, department, manager, salary, commission and status.", grain: "one person." },
    salary_history: { role: "Every pay change: hire, merit, promotion, market adjustment or demotion.", grain: "one pay change for one employee." },
    performance_reviews: { role: "Reviews with a reviewer, date, 1–5 rating and comment.", grain: "one review of one employee." },
  },
  groups: [
    { label: "Organisation", tables: ["locations", "departments", "jobs"] },
    { label: "People", tone: "highlight", tables: ["employees"] },
    { label: "History", tone: "advanced", tables: ["salary_history", "performance_reviews"] },
  ],
  glossary: [
    { table: "employees", column: "manager_id", md: "The manager's `employee_id`. NULL for the CEO and for one contractor.", tone: "advanced" },
    { table: "employees", column: "department_id", md: "NULL for one employee (the contractor): an inner join to departments drops them.", tone: "warning" },
    { table: "employees", column: "salary", md: "Current annual salary, rounded to the nearest 500: expect ties." },
    { table: "employees", column: "commission_pct", md: "Only set for 25 Sales employees; NULL everywhere else." },
    { table: "employees", column: "is_active", md: "FALSE for 11 leavers, who also have a `termination_date`." },
    { table: "jobs", column: "min_salary", md: "Bottom of the pay band for the job; `max_salary` is the top." },
    { table: "departments", column: "budget", md: "Annual budget; NULL for Legal." },
    { table: "salary_history", column: "old_salary", md: "Salary before the change; NULL on the 44 hire rows." },
    { table: "salary_history", column: "reason", md: "hire, merit, promotion, market_adjustment or demotion." },
    { table: "performance_reviews", column: "reviewer_id", md: "The reviewing employee; a second foreign key to `employees`." },
    { table: "performance_reviews", column: "rating", md: "1 to 5; NULL for 26 reviews still in progress.", tone: "warning" },
  ],
  keyPaths: [
    { title: "Employee to manager", tables: ["employees"], md: "Self-join `employees e` to `employees m` on `m.employee_id = e.manager_id`; repeat the step (recursive CTE) to walk the whole chain." },
    { title: "Employee to department to location", tables: ["employees", "departments", "locations"], md: "Where people sit. Both links can be NULL (contractor without a department, Research without a location): use LEFT JOIN when counting." },
    { title: "Employee to job band", tables: ["employees", "jobs"], md: "Compare `salary` with the band of the job: position in band, out-of-band checks." },
    { title: "Employee to history", tables: ["employees", "salary_history", "performance_reviews"], md: "One-to-many twice. Join only one history table at a time, or aggregate each first, or the rows multiply." },
  ],
  samples: [
    { table: "employees", columns: ["employee_id", "first_name", "last_name", "job_id", "salary", "manager_id", "department_id", "is_active"], orderBy: "employee_id", limit: 5, note: "the CEO (employee 1) has no manager; the VP and the directors report to employee 1." },
    { table: "departments", columns: ["department_id", "department_name", "location_id", "budget"], orderBy: "department_id", where: "department_id >= 8", limit: 3, note: "Legal has no budget, Research has no location." },
    { table: "jobs", columns: ["job_id", "job_title", "min_salary", "max_salary"], orderBy: "job_id", limit: 4 },
    { table: "salary_history", columns: ["salary_history_id", "employee_id", "effective_date", "old_salary", "new_salary", "reason"], orderBy: "salary_history_id", limit: 4 },
    { table: "performance_reviews", columns: ["review_id", "employee_id", "reviewer_id", "review_date", "rating"], orderBy: "review_id", limit: 4 },
    { table: "locations", columns: ["location_id", "city", "country", "postal_code"], orderBy: "location_id", limit: 5 },
  ],
  concepts: [
    { label: "Self join", md: "Employees beside their managers.", guide: "self-join" },
    { label: "Recursive CTE", md: "Levels of the reporting chain, everyone under a director.", guide: "cte" },
    { label: "LEFT JOIN", md: "Departments with no staff, employees with no reviews.", guide: "left-join" },
    { label: "Correlated subquery", md: "Each employee against their own department's average.", guide: "correlated-subquery" },
    { label: "Ranking with ties", md: "Top earners per department when salaries repeat.", guide: "rank-vs-dense-rank-vs-row-number" },
    { label: "LAG over history", md: "Change between consecutive reviews or salaries.", guide: "lag-and-lead" },
    { label: "NULL handling", md: "Missing managers, departments, budgets and ratings.", guide: "null-handling-coalesce" },
  ],
  questions: [
    "What is the headcount and average salary of each department, including empty ones?",
    "Who earns more than their department's average, and who is outside their job's pay band?",
    "Who reports to whom, how deep is the hierarchy, and how many people sit under each director?",
    "Who are the top earners per department when salaries tie?",
    "How did each employee's pay change over time, and who was demoted?",
    "Whose rating dropped between two reviews, and who has never been reviewed?",
  ],
  useCases: [
    "**Headcount and payroll reporting** per department and location.",
    "**Pay equity:** salary against the job band and the department average.",
    "**Org design:** span of control and depth of the reporting chain.",
    "**Attrition:** leavers per department and tenure at termination.",
    "**Performance calibration:** rating distributions per reviewer and department.",
  ],
  queries: [
    {
      id: "employee-directory", kind: "join", title: "Directory with job, department and manager",
      question: "List every employee with their job title, department and manager's name.",
      sql: `SELECT e.employee_id,
       e.first_name || ' ' || e.last_name AS employee,
       j.job_title,
       d.department_name,
       m.first_name || ' ' || m.last_name AS manager
FROM employees e
JOIN jobs j ON j.job_id = e.job_id
LEFT JOIN departments d ON d.department_id = e.department_id
LEFT JOIN employees m ON m.employee_id = e.manager_id
ORDER BY e.employee_id;`,
      explain: "`job_id` is NOT NULL, so an inner join is safe there. Department and manager can be NULL, so both are LEFT JOINs: all 200 employees stay in the result. `employees` appears twice, once as the person (`e`) and once as the manager (`m`).",
      flow: {
        nodes: [
          { id: "e", label: "employees e", shape: "db" },
          { id: "j", label: "jobs", sub: "INNER: always set", shape: "db" },
          { id: "d", label: "departments", sub: "LEFT: may be NULL", shape: "db" },
          { id: "m", label: "employees m", sub: "LEFT: the manager", shape: "db" },
          { id: "o", label: "200 rows, one per employee", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "e", to: "j", label: "job_id" }, { from: "e", to: "d", label: "department_id", dashed: true }, { from: "e", to: "m", label: "manager_id", dashed: true }, { from: "j", to: "o" }, { from: "d", to: "o" }, { from: "m", to: "o" }],
      },
      annotations: [{ line: 9, note: "LEFT keeps the contractor with no department", tone: "definition" }, { line: 10, note: "self-join: the manager row", tone: "definition" }],
    },
    {
      id: "department-headcount", kind: "aggregation", title: "Headcount and pay per department",
      question: "How many active employees does each department have, and what do they earn?",
      sql: `SELECT d.department_name,
       COUNT(e.employee_id) AS headcount,
       ROUND(AVG(e.salary), 0) AS avg_salary,
       MAX(e.salary) AS max_salary
FROM departments d
LEFT JOIN employees e
       ON e.department_id = d.department_id
      AND e.is_active
GROUP BY d.department_name
ORDER BY headcount DESC, d.department_name;`,
      explain: "Start from `departments` so Research, with nobody in it, still appears. The `is_active` filter sits in the `ON` clause: in `WHERE` it would remove Research again. `COUNT(e.employee_id)` counts matched employees only, giving 0, where `COUNT(*)` would give 1.",
      flow: {
        nodes: [
          { id: "d", label: "departments", sub: "all 10", shape: "db" },
          { id: "e", label: "active employees", sub: "filter in ON", shape: "db" },
          { id: "g", label: "GROUP BY department", sub: "COUNT, AVG, MAX" },
          { id: "o", label: "10 rows, Research = 0", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "d", to: "g" }, { from: "e", to: "g", dashed: true, label: "LEFT JOIN" }, { from: "g", to: "o" }],
      },
      annotations: [{ line: 8, note: "filter here, not in WHERE", tone: "warning" }],
      watch: { tone: "warning", md: "`COUNT(*)` would report 1 employee in Research: the NULL-extended row is still a row." },
      show: 10,
    },
    {
      id: "above-department-average", kind: "subquery", title: "Paid above their department's average",
      question: "Which active employees earn more than the average of their own department?",
      sql: `SELECT e.employee_id,
       e.first_name || ' ' || e.last_name AS employee,
       d.department_name,
       e.salary
FROM employees e
JOIN departments d ON d.department_id = e.department_id
WHERE e.is_active
  AND e.salary > (SELECT AVG(x.salary)
                  FROM employees x
                  WHERE x.department_id = e.department_id
                    AND x.is_active)
ORDER BY d.department_name, e.salary DESC, e.employee_id;`,
      explain: "The subquery is correlated: it reads `e.department_id` from the outer row, so it computes a different average for each department. The inner query applies the same `is_active` filter as the outer one, so the comparison is like with like.",
      flow: {
        nodes: [
          { id: "e", label: "Each active employee", shape: "db" },
          { id: "a", label: "Average of the same department", sub: "correlated subquery", tone: "advanced" },
          { id: "c", label: "salary > average?", shape: "diamond" },
          { id: "o", label: "Above-average earners", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "e", to: "a", label: "department_id" }, { from: "e", to: "c" }, { from: "a", to: "c", dashed: true }, { from: "c", to: "o", label: "yes" }],
      },
    },
    {
      id: "top-earners-per-department", kind: "window", title: "Top three salaries per department, ties kept",
      question: "Who holds the three highest salaries in each department?",
      sql: `SELECT department_name, employee, salary, salary_rank
FROM (
  SELECT d.department_name,
         e.first_name || ' ' || e.last_name AS employee,
         e.salary,
         DENSE_RANK() OVER (PARTITION BY d.department_id
                            ORDER BY e.salary DESC) AS salary_rank
  FROM employees e
  JOIN departments d ON d.department_id = e.department_id
  WHERE e.is_active
) ranked
WHERE salary_rank <= 3
ORDER BY department_name, salary_rank, employee;`,
      explain: "`DENSE_RANK` gives equal salaries the same rank and does not skip the next one. In Customer Support two people earn 65,000.00 and share rank 3, so the department returns four rows. `ROW_NUMBER` would drop one of them arbitrarily.",
      flow: {
        nodes: [
          { id: "e", label: "Active employees + department", shape: "db" },
          { id: "w", label: "DENSE_RANK by salary", sub: "PARTITION BY department", tone: "advanced" },
          { id: "f", label: "rank <= 3", shape: "diamond" },
          { id: "o", label: "Top 3 per department, ties kept", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "e", to: "w" }, { from: "w", to: "f" }, { from: "f", to: "o" }],
      },
      show: 6,
    },
    {
      id: "hierarchy-levels", kind: "cte", title: "Levels of the reporting chain",
      question: "How many people sit at each level below the top of the organisation?",
      sql: `WITH RECURSIVE chain AS (
  SELECT employee_id, 0 AS depth
  FROM employees
  WHERE manager_id IS NULL
  UNION ALL
  SELECT e.employee_id, c.depth + 1
  FROM employees e
  JOIN chain c ON e.manager_id = c.employee_id
)
SELECT depth, COUNT(*) AS employees
FROM chain
GROUP BY depth
ORDER BY depth;`,
      explain: "The anchor selects the roots (no manager). Each recursive step adds the people who report to someone already in `chain`, one level deeper. It stops when a step finds nobody new. Level 0 holds two people: the CEO and the contractor who has no manager.",
      flow: {
        nodes: [
          { id: "a", label: "Anchor", sub: "manager_id IS NULL", shape: "db" },
          { id: "r", label: "Recursive step", sub: "reports of the previous level", tone: "advanced" },
          { id: "s", label: "New rows found?", shape: "diamond" },
          { id: "g", label: "COUNT per depth", tone: "result", shape: "pill" },
        ],
        edges: [{ from: "a", to: "r" }, { from: "r", to: "s" }, { from: "s", to: "r", label: "yes: repeat, depth + 1" }, { from: "s", to: "g", label: "no new rows" }],
      },
      watch: { tone: "warning", md: "A cycle in `manager_id` would make this run forever; PostgreSQL's `CYCLE` clause or a depth limit guards against it." },
    },
  ],
  watchOuts: [
    "Two employees have no manager (the CEO and contractor 200), and the contractor has no department: inner joins drop them.",
    "Research has no employees and no location; Legal has no budget. Start from `departments` with a LEFT JOIN to keep them.",
    "11 leavers are still in `employees` (`is_active = FALSE`): filter them consistently, or headcounts and averages disagree.",
    "Salaries are multiples of 500, so ranks tie often: choose `RANK`, `DENSE_RANK` or `ROW_NUMBER` on purpose.",
    "15 full names are shared by two people: never group or join on names.",
    "26 reviews have no rating yet, and 28 employees have never been reviewed: `AVG(rating)` ignores the first, an inner join hides the second.",
    "Salary history contains 14 demotions; hire rows have a NULL `old_salary`, so raise percentages need a guard.",
  ],
  observations: [
    { md: "200 employees: 189 active, 11 who have left.", sql: "SELECT COUNT(*), COUNT(*) FILTER (WHERE is_active), COUNT(*) FILTER (WHERE NOT is_active) FROM employees", expect: [[200, 189, 11]] },
    { md: "Engineering is the largest department with 44 active people; Research has none.", sql: "SELECT d.department_name, COUNT(e.employee_id) FROM departments d LEFT JOIN employees e ON e.department_id = d.department_id AND e.is_active WHERE d.department_name IN ('Engineering', 'Research') GROUP BY d.department_name ORDER BY 1", expect: [["Engineering", 44], ["Research", 0]] },
    { md: "The chain is four levels deep: 2 roots, 9 direct reports of the CEO, 8 managers below them and 181 staff.", sql: "WITH RECURSIVE c AS (SELECT employee_id, 0 AS d FROM employees WHERE manager_id IS NULL UNION ALL SELECT e.employee_id, c.d + 1 FROM employees e JOIN c ON e.manager_id = c.employee_id) SELECT d, COUNT(*) FROM c GROUP BY d ORDER BY d", expect: [[0, 2], [1, 9], [2, 8], [3, 181]] },
    { md: "68 active employees earn more than their department's average.", sql: "SELECT COUNT(*) FROM employees e WHERE e.is_active AND e.department_id IS NOT NULL AND e.salary > (SELECT AVG(x.salary) FROM employees x WHERE x.department_id = e.department_id AND x.is_active)", expect: [[68]] },
    { md: "Every salary sits inside its job's band: no out-of-band pay to find.", sql: "SELECT COUNT(*) FROM employees e JOIN jobs j ON j.job_id = e.job_id WHERE e.salary < j.min_salary OR e.salary > j.max_salary", expect: [[0]] },
    { md: "Merit raises are the most common pay change (148 of 359); 14 changes are demotions.", sql: "SELECT COUNT(*) FILTER (WHERE reason = 'merit'), COUNT(*) FILTER (WHERE reason = 'demotion'), COUNT(*) FROM salary_history", expect: [[148, 14, 359]] },
    { md: "15 full names belong to two different people each: group and join by `employee_id`, never by name.", sql: "SELECT COUNT(*) FROM (SELECT first_name, last_name FROM employees GROUP BY 1, 2 HAVING COUNT(*) > 1) t", expect: [[15]] },
  ],
  verify: [
    { md: "employees with NULL manager / NULL department", sql: "SELECT employee_id, manager_id, department_id FROM employees WHERE manager_id IS NULL OR department_id IS NULL ORDER BY employee_id", expect: [[1, null, 1], [200, null, null]] },
    { md: "commission only in Sales", sql: "SELECT COUNT(*), MIN(d.department_name), MAX(d.department_name) FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.commission_pct IS NOT NULL", expect: [[25, "Sales", "Sales"]] },
    { md: "salaries are multiples of 500", sql: "SELECT COUNT(*) FROM employees WHERE salary % 500 <> 0", expect: [[0]] },
    { md: "Legal budget NULL, Research location NULL", sql: "SELECT department_name, location_id, budget FROM departments WHERE budget IS NULL OR location_id IS NULL ORDER BY department_id", expect: [["Legal", 8, null], ["Research", null, "2300000.00"]] },
    { md: "hire rows have NULL old_salary", sql: "SELECT COUNT(*) FILTER (WHERE reason = 'hire'), COUNT(*) FILTER (WHERE reason = 'hire' AND old_salary IS NULL) FROM salary_history", expect: [[44, 44]] },
    { md: "employees never reviewed", sql: "SELECT COUNT(*) FROM employees e WHERE NOT EXISTS (SELECT 1 FROM performance_reviews r WHERE r.employee_id = e.employee_id)", expect: [[28]] },
    { md: "Research has no location and no employees", sql: "SELECT d.location_id, COUNT(e.employee_id) FROM departments d LEFT JOIN employees e ON e.department_id = d.department_id WHERE d.department_name = 'Research' GROUP BY d.location_id", expect: [[null, 0]] },
    { md: "NULL ratings", sql: "SELECT COUNT(*) FILTER (WHERE rating IS NULL), COUNT(*) FROM performance_reviews", expect: [[26, 544]] },
    { md: "locations: 8 cities, 5 countries; 10 departments", sql: "SELECT (SELECT COUNT(*) FROM locations), (SELECT COUNT(DISTINCT country) FROM locations), (SELECT COUNT(*) FROM departments)", expect: [[8, 5, 10]] },
    { md: "terminated employees have a termination_date", sql: "SELECT COUNT(*) FROM employees WHERE NOT is_active AND termination_date IS NOT NULL", expect: [[11]] },
    { md: "two Customer Support employees tie at 65000 (rank 3)", sql: "SELECT COUNT(*) FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE d.department_name = 'Customer Support' AND e.is_active AND e.salary = 65000", expect: [[2]] },
  ],
  takeaways: [
    "Decide on `is_active` first and apply it consistently: in the join, the subquery and the outer query alike.",
    "Hierarchies need a self-join for one level and a recursive CTE for all levels; always check who has a NULL manager.",
  ],
  tags: ["hr", "employees", "self join", "recursive cte", "hierarchy", "salary", "window functions"],
};
