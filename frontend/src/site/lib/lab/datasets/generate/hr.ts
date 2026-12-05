/**
 * Deterministic generator for the original "hr" dataset (Phase 6 stage 1).
 * The committed snapshot src/site/content/datasets/hr/dataset.json must equal generateHr() (test). To regenerate:
 *   DATASET_WRITE=1 DATASET_ONLY=hr TZ=UTC npx vitest run src/test/siteLabDataset.test.ts
 * All names are synthetic random combinations; no real company, person or record is represented.
 *
 * Model: a software company founded in January 2017, simulated month by month to 2025-12-31 (the "as of" date).
 * Each month: attrition (department hazard x last rating x contract type x first-year factor), the April pay review
 * (merit and promotions driven by the last rating), the December performance review, then hiring back to a growing
 * per-department headcount target. One Marketing layoff (2023-06-30) and one market adjustment (2022-07-01).
 * Only comparisons, integer arithmetic and Math.round/floor on the seeded PRNG are used, so output is stable.
 */
import type { Cell, DatasetDoc, DatasetTable } from "../../contract";
import { ddlOf } from "../loader";

export const HR_SEED = 20261205;

/** mulberry32: small seeded PRNG, stable across engines (same as sales.ts). */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY_MS = 86_400_000;
const BASE = Date.UTC(2017, 0, 1);
const dayOf = (y: number, m: number, d: number) => Math.round((Date.UTC(y, m - 1, d) - BASE) / DAY_MS);
const iso = (n: number) => new Date(BASE + n * DAY_MS).toISOString().slice(0, 10);
const money = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
/** Round a positive cents amount to whole hundreds of dollars. */
const round100 = (cents: number) => Math.round(cents / 10000) * 10000;
/** round(100 * part / whole, 1) with half-up ties, as PostgreSQL numeric round does for positive values; returns tenths. */
const pctTenths = (part: number, whole: number) => Math.floor((2000 * part + whole) / (2 * whole));
const pctText = (tenths: number) => `${Math.floor(tenths / 10)}.${tenths % 10}`;

const FIRST_YEAR = 2017;
const MONTHS = 9 * 12; // 2017-01 .. 2025-12
const AS_OF = dayOf(2025, 12, 31);
const Y2025 = dayOf(2025, 1, 1);

interface Dept {
  name: string;
  costCenter: string;
  location: string;
  /** Monthly probability that a staff member leaves, before multipliers. */
  hazard: number;
  /** Staff headcount target (heads excluded) in Jan 2017 and Dec 2025; linear in between. */
  start: number;
  end: number;
  titles: [string, string, string, string];
  /** Hiring salary midpoint per level 1..4, in cents. */
  base: [number, number, number, number];
}

const DEPTS: Dept[] = [
  { name: "Engineering", costCenter: "CC-110", location: "Head office", hazard: 0.008, start: 4, end: 74, titles: ["Software Engineer I", "Software Engineer II", "Senior Software Engineer", "Staff Engineer"], base: [7200000, 9000000, 11800000, 14500000] },
  { name: "Sales", costCenter: "CC-120", location: "Head office", hazard: 0.016, start: 3, end: 44, titles: ["Sales Development Rep", "Account Executive", "Senior Account Executive", "Sales Manager"], base: [4800000, 6200000, 7800000, 9800000] },
  { name: "Customer Support", costCenter: "CC-130", location: "Riverside hub", hazard: 0.021, start: 2, end: 50, titles: ["Support Associate", "Support Specialist", "Senior Support Specialist", "Support Team Lead"], base: [3900000, 4600000, 5500000, 6600000] },
  { name: "Marketing", costCenter: "CC-140", location: "Head office", hazard: 0.011, start: 1, end: 22, titles: ["Marketing Coordinator", "Marketing Specialist", "Senior Marketing Specialist", "Marketing Manager"], base: [5000000, 6400000, 8200000, 10200000] },
  { name: "Finance", costCenter: "CC-150", location: "Head office", hazard: 0.006, start: 1, end: 13, titles: ["Accountant", "Financial Analyst", "Senior Financial Analyst", "Finance Manager"], base: [5600000, 6800000, 8400000, 10500000] },
  { name: "People Operations", costCenter: "CC-160", location: "Remote", hazard: 0.009, start: 1, end: 11, titles: ["People Coordinator", "People Partner", "Senior People Partner", "People Operations Manager"], base: [5000000, 6200000, 7600000, 9400000] },
  { name: "Operations", costCenter: "CC-170", location: "Riverside hub", hazard: 0.01, start: 2, end: 25, titles: ["Operations Associate", "Operations Analyst", "Senior Operations Analyst", "Operations Manager"], base: [4400000, 5600000, 7000000, 8800000] },
];
const MARKETING = 3;
const LAYOFF_DAY = dayOf(2023, 6, 30);
const LAYOFF_COUNT = 5;

const FIRST = ["Aden", "Brisa", "Calla", "Doran", "Elsie", "Faro", "Greer", "Hollis", "Isla", "Jonah", "Kaia", "Leander", "Mirela", "Nadim", "Odette", "Pascal", "Quinta", "Rafe", "Selma", "Tobin", "Una", "Vesna", "Wilder", "Yara", "Zev", "Amara", "Bastian", "Cleo", "Dario", "Eira"];
const LAST = ["Ashgrove", "Bellamy", "Carrow", "Dunmore", "Elwood", "Fairley", "Glenning", "Harrow", "Ingleby", "Kerrow", "Lindqvist", "Marlowe", "Northcott", "Okafor", "Penhale", "Quarrie", "Redfern", "Saltash", "Thornbury", "Underhill", "Varga", "Westcott", "Yelland", "Zamora", "Abernath", "Brightwell", "Cardell", "Delacourt"];

const RATING_MULT: Record<number, number> = { 1: 3.0, 2: 1.8, 3: 1.0, 4: 0.8, 5: 0.9 };
const MERIT_PERMILLE: Record<number, number> = { 1: 0, 2: 15, 3: 30, 4: 40, 5: 55 };
const PROMO_P: Record<number, number> = { 1: 0, 2: 0, 3: 0.06, 4: 0.2, 5: 0.35 };
const TYPE_MULT: Record<string, number> = { "Full-time": 1, "Part-time": 1.4, Contract: 2.2 };

interface Emp {
  id: number;
  first: string;
  last: string;
  dept: number;
  manager: number | null;
  level: number;
  title: string;
  type: string;
  hireDay: number;
  termDay: number | null;
  reason: string | null;
  talent: number;
  lastRating: number | null;
  salary: number;
  head: boolean;
}

export function generateHr(seed = HR_SEED): DatasetDoc {
  const r = prng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];

  const emps: Emp[] = [];
  const salaryRows: Cell[][] = [];
  const reviewRows: Cell[][] = [];
  const addSalary = (e: Emp, day: number, reason: string) => salaryRows.push([salaryRows.length + 1, e.id, iso(day), money(e.salary), e.level, reason]);
  const activeOn = (e: Emp, day: number) => e.hireDay <= day && (e.termDay === null || e.termDay > day);

  // Founding team: CEO (id 1, in Operations) and one head per department (ids 2..8), all hired in January 2017. Heads never leave
  // in this model, so every staff manager_id stays valid for the whole history.
  const founder = (dept: number, title: string, salary: number, manager: number | null, day: number): Emp => {
    const e: Emp = { id: emps.length + 1, first: pick(FIRST), last: pick(LAST), dept, manager, level: 5, title, type: "Full-time", hireDay: day, termDay: null, reason: null, talent: 0.6, lastRating: null, salary, head: true };
    emps.push(e);
    addSalary(e, day, "Hire");
    return e;
  };
  founder(6, "Chief Executive Officer", 21000000, null, dayOf(2017, 1, 2));
  const heads = DEPTS.map((d, i) => founder(i, `Head of ${d.name}`, round100(d.base[3] * 1.3), 1, dayOf(2017, 1, 2 + i)));

  for (let m = 0; m < MONTHS; m++) {
    const y = FIRST_YEAR + Math.floor(m / 12);
    const mo = (m % 12) + 1;
    const ms = dayOf(y, mo, 1);
    const len = dayOf(y, mo + 1, 1) - ms;

    // 1. Attrition among staff hired before this month. Leaving day is 2nd..last of the month.
    for (const e of emps) {
      if (e.head || e.termDay !== null || e.hireDay >= ms) continue;
      const p = DEPTS[e.dept].hazard * (e.lastRating === null ? 1 : RATING_MULT[e.lastRating]) * TYPE_MULT[e.type] * (ms - e.hireDay < 365 ? 1.3 : 1);
      if (r() >= p) continue;
      e.termDay = ms + 1 + Math.floor(r() * (len - 1));
      if (e.type === "Contract" && r() < 0.7) e.reason = "Contract ended";
      else if ((e.lastRating !== null && e.lastRating <= 2 && r() < 0.6) || r() < 0.12) e.reason = "Involuntary";
      else e.reason = "Voluntary";
    }
    if (y === 2023 && mo === 6) {
      const pool = emps.filter((e) => !e.head && e.dept === MARKETING && e.termDay === null && e.hireDay < LAYOFF_DAY);
      for (let k = 0; k < LAYOFF_COUNT && pool.length; k++) {
        const e = pool.splice(Math.floor(r() * pool.length), 1)[0];
        e.termDay = LAYOFF_DAY;
        e.reason = "Layoff";
      }
    }

    // 2. One-off market adjustment for Engineering and Customer Support staff.
    if (y === 2022 && mo === 7) {
      for (const e of emps) {
        if (e.head || (e.dept !== 0 && e.dept !== 2) || e.hireDay >= ms || !activeOn(e, ms)) continue;
        e.salary = round100((e.salary * 104) / 100);
        addSalary(e, ms, "Market adjustment");
      }
    }

    // 3. April pay review (effective 1 April) for people with at least 180 days of service.
    if (mo === 4) {
      for (const e of emps) {
        if (e.hireDay > ms - 180 || !activeOn(e, ms)) continue;
        if (e.head) {
          e.salary = round100((e.salary * 103) / 100);
          addSalary(e, ms, "Merit increase");
          continue;
        }
        const merit = e.lastRating === null ? 25 : MERIT_PERMILLE[e.lastRating];
        const promoted = e.level < 4 && e.lastRating !== null && r() < PROMO_P[e.lastRating];
        if (promoted) {
          e.level += 1;
          e.title = DEPTS[e.dept].titles[e.level - 1];
          e.salary = Math.max(round100((e.salary * (1100 + merit)) / 1000), round100(DEPTS[e.dept].base[e.level - 1] * 0.95));
          addSalary(e, ms, "Promotion");
        } else if (merit > 0) {
          e.salary = round100((e.salary * (1000 + merit)) / 1000);
          addSalary(e, ms, "Merit increase");
        }
      }
    }

    // 4. December performance review for people hired by 1 October and still employed on 20 December (CEO excluded).
    if (mo === 12) {
      for (const e of emps) {
        if (e.id === 1 || e.hireDay > dayOf(y, 10, 1) || !activeOn(e, dayOf(y, 12, 20))) continue;
        if (r() < 0.04) {
          reviewRows.push([reviewRows.length + 1, e.id, y, null, null, "Deferred"]);
          continue;
        }
        const u = (r() + e.talent) / 2;
        const rating = u < 0.158 ? 1 : u < 0.316 ? 2 : u < 0.582 ? 3 : u < 0.776 ? 4 : 5;
        reviewRows.push([reviewRows.length + 1, e.id, y, iso(dayOf(y, 12, 1) + Math.floor(r() * 20)), rating, "Completed"]);
        e.lastRating = rating;
      }
    }

    // 5. Hiring back to the department target. People leaving later this month are already counted as gone.
    const hires: Emp[] = [];
    DEPTS.forEach((d, di) => {
      let target = Math.round(d.start + ((d.end - d.start) * m) / (MONTHS - 1));
      if (di === MARKETING && ms >= LAYOFF_DAY) target -= LAYOFF_COUNT;
      const active = emps.filter((e) => !e.head && e.dept === di && e.termDay === null).length;
      for (let k = active; k < target; k++) {
        const u = r();
        const level = u < 0.45 ? 1 : u < 0.75 ? 2 : u < 0.93 ? 3 : 4;
        const t = r();
        const type = t < 0.08 ? "Contract" : t < 0.14 ? "Part-time" : "Full-time";
        const hireDay = ms + Math.floor(r() * len);
        const salary = round100(d.base[level - 1] * (0.92 + 0.16 * r()));
        hires.push({ id: 0, first: pick(FIRST), last: pick(LAST), dept: di, manager: heads[di].id, level, title: d.titles[level - 1], type, hireDay, termDay: null, reason: null, talent: r(), lastRating: null, salary, head: false });
      }
    });
    hires.sort((a, b) => a.hireDay - b.hireDay || a.dept - b.dept);
    for (const e of hires) {
      e.id = emps.length + 1;
      emps.push(e);
      addSalary(e, e.hireDay, "Hire");
    }
  }

  const departments: Cell[][] = DEPTS.map((d, i) => [i + 1, d.name, d.costCenter, d.location]);
  const employees: Cell[][] = emps.map((e) => [e.id, e.first, e.last, e.dept + 1, e.manager, e.title, e.level, e.type, iso(e.hireDay), e.termDay === null ? null : iso(e.termDay), e.reason]);

  // Expected outcomes, computed here in integers and re-checked on PGlite by the dataset test.
  const byDept = <T,>(f: (di: number) => T) => DEPTS.map((_, di) => f(di));
  const headcount = byDept((di) => ({ di, n: emps.filter((e) => e.dept === di && e.termDay === null).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.di - b.di)
    .map((x) => [DEPTS[x.di].name, String(x.n)]);

  const attrition = byDept((di) => {
    const exposed = emps.filter((e) => e.dept === di && e.hireDay <= AS_OF && (e.termDay === null || e.termDay >= Y2025));
    const leavers = exposed.filter((e) => e.termDay !== null).length;
    return { di, leavers, n: exposed.length, t: pctTenths(leavers, exposed.length) };
  })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.t - a.t || a.di - b.di)
    .map((x) => [DEPTS[x.di].name, String(x.leavers), String(x.n), pctText(x.t)]);

  const latest = new Map<number, { day: string; cents: number }>();
  for (const s of salaryRows) {
    const cur = latest.get(s[1] as number);
    if (!cur || (s[2] as string) > cur.day) latest.set(s[1] as number, { day: s[2] as string, cents: Math.round(Number(s[3]) * 100) });
  }
  const avgSalary = byDept((di) => {
    const act = emps.filter((e) => e.dept === di && e.termDay === null);
    const sum = act.reduce((acc, e) => acc + latest.get(e.id)!.cents, 0);
    return { di, n: act.length, avg: act.length ? Math.floor((2 * sum + act.length) / (2 * act.length)) : 0 };
  })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.avg - a.avg || a.di - b.di)
    .map((x) => [DEPTS[x.di].name, String(x.n), money(x.avg)]);

  const empById = new Map(emps.map((e) => [e.id, e]));
  const bands = new Map<string, { n: number; vol: number }>();
  for (const rv of reviewRows) {
    if (rv[2] !== 2024) continue;
    const e = empById.get(rv[1] as number)!;
    if (e.termDay !== null && e.termDay < Y2025) continue;
    const rating = rv[4] as number | null;
    const band = rating === null ? "Deferred" : rating >= 4 ? "High (4-5)" : rating === 3 ? "Mid (3)" : "Low (1-2)";
    const b = bands.get(band) ?? { n: 0, vol: 0 };
    b.n += 1;
    if (e.reason === "Voluntary") b.vol += 1;
    bands.set(band, b);
  }
  const bandRows = ["Deferred", "High (4-5)", "Low (1-2)", "Mid (3)"]
    .filter((k) => bands.has(k))
    .map((k) => {
      const b = bands.get(k)!;
      return [k, String(b.n), String(b.vol), pctText(pctTenths(b.vol, b.n))];
    });

  const tables: DatasetTable[] = [
    {
      name: "departments",
      description: "The seven departments of the company. Department heads are the employees whose manager is the CEO (employee 1).",
      columns: [
        { name: "department_id", type: "int", nullable: false, pk: true, description: "Department identifier." },
        { name: "name", type: "text", nullable: false, description: "Department name." },
        { name: "cost_center", type: "text", nullable: false, description: "Finance cost-centre code the department's payroll is booked to." },
        { name: "location", type: "text", nullable: false, description: "Main work location: Head office, Riverside hub or Remote." },
      ],
      rows: departments,
    },
    {
      name: "employees",
      description: "Everyone ever employed from January 2017 to 2025-12-31, current and former. A NULL termination_date means still employed on 2025-12-31.",
      columns: [
        { name: "employee_id", type: "int", nullable: false, pk: true, description: "Employee identifier, assigned in hiring order." },
        { name: "first_name", type: "text", nullable: false, description: "Synthetic first name (not a real person)." },
        { name: "last_name", type: "text", nullable: false, description: "Synthetic last name (not a real person)." },
        { name: "department_id", type: "int", nullable: false, ref: { table: "departments", column: "department_id" }, description: "Department the employee works in (current, or last before leaving)." },
        { name: "manager_id", type: "int", nullable: true, ref: { table: "employees", column: "employee_id" }, description: "Direct manager. NULL only for the CEO; department heads report to the CEO, staff to their department head." },
        { name: "job_title", type: "text", nullable: false, description: "Current job title, or the last title held before leaving." },
        { name: "job_level", type: "int", nullable: false, description: "Career level: 1 entry, 2 intermediate, 3 senior, 4 lead or manager, 5 department head or CEO." },
        { name: "employment_type", type: "text", nullable: false, description: "Full-time, Part-time or Contract." },
        { name: "hire_date", type: "date", nullable: false, description: "First day of employment." },
        { name: "termination_date", type: "date", nullable: true, description: "Last day of employment; NULL while the employee is still employed." },
        { name: "termination_reason", type: "text", nullable: true, description: "Voluntary (resigned), Involuntary (dismissed), Layoff (2023 restructuring) or Contract ended; NULL while employed." },
      ],
      rows: employees,
    },
    {
      name: "salary_history",
      description: "Every change to an employee's annual base salary, starting with the hiring salary. The latest row per employee is the current (or final) salary.",
      columns: [
        { name: "salary_id", type: "int", nullable: false, pk: true, description: "Salary change identifier." },
        { name: "employee_id", type: "int", nullable: false, ref: { table: "employees", column: "employee_id" }, description: "Employee whose salary changed." },
        { name: "effective_date", type: "date", nullable: false, description: "Date the new salary took effect. At most one change per employee per day." },
        { name: "annual_salary", type: "money", nullable: false, description: "Annual base salary in dollars from the effective date." },
        { name: "job_level", type: "int", nullable: false, description: "Career level held from the effective date (rises by one on a promotion)." },
        { name: "change_reason", type: "text", nullable: false, description: "Hire, Merit increase, Promotion (1 April pay reviews) or Market adjustment (1 July 2022)." },
      ],
      rows: salaryRows,
    },
    {
      name: "performance_reviews",
      description: "Annual December performance reviews for employees hired by 1 October of that year and still employed on 20 December. The CEO is not reviewed.",
      columns: [
        { name: "review_id", type: "int", nullable: false, pk: true, description: "Review identifier." },
        { name: "employee_id", type: "int", nullable: false, ref: { table: "employees", column: "employee_id" }, description: "Employee reviewed." },
        { name: "review_year", type: "int", nullable: false, description: "Calendar year the review covers." },
        { name: "review_date", type: "date", nullable: true, description: "Date the review was completed; NULL when the review was deferred." },
        { name: "rating", type: "int", nullable: true, description: "Rating 1 (does not meet expectations) to 5 (exceptional); NULL when the review was deferred." },
        { name: "status", type: "text", nullable: false, description: "Completed, or Deferred (for example on leave); deferred reviews have no date and no rating." },
      ],
      rows: reviewRows,
    },
  ];

  const pct = (cond: string) => `ROUND(100.0 * COUNT(*) FILTER (WHERE ${cond}) / COUNT(*), 1)`;
  return {
    id: "hr",
    version: 1,
    title: "HR analytics",
    description: "Nine years of workforce records for a growing software company: departments, employees, salary history and performance reviews.",
    context:
      "You are the people analyst at a software company founded in January 2017 that has grown to about 250 people by the end of 2025. The leadership team is worried about attrition in customer-facing teams and wants to know who is leaving, whether strong performers are among them, and how pay and headcount compare across departments. All figures are as of 2025-12-31.",
    objectives: [
      "Treat NULL termination dates as current employees and compute headcount as of a date.",
      "Compute attrition rates per department with a clear denominator (employees exposed during the year).",
      "Pick the latest row per employee from a history table (DISTINCT ON or a window function) to get current salary.",
      "Join reviews to leavers to compare voluntary attrition across performance bands, handling deferred (NULL) ratings.",
      "Walk the manager hierarchy with a self-join.",
    ],
    licence: { kind: "original", text: "Original synthetic data generated by DataForge from a fixed seed. Names are random combinations of invented first and last names. No real company, person or record." },
    provenance: { generator: "src/site/lib/lab/datasets/generate/hr.ts", seed, generatedAt: "deterministic" },
    related: ["case:hr-department-performance#active-headcount", "case:hr-department-performance#ratings-2024", "case:hr-department-performance#current-salary", "case:hr-department-performance#promotions-2025", "case:hr-employee-attrition#leavers-by-reason", "case:hr-employee-attrition#leavers-per-year", "case:hr-employee-attrition#attrition-2025", "case:hr-employee-attrition#first-year-leavers", "case:hr-employee-attrition#voluntary-by-rating"],
    ddl: ddlOf(tables),
    sample: Object.fromEntries(tables.map((t) => [t.name, t.rows.slice(0, 3)])),
    tables,
    outcomes: [
      {
        id: "headcount-by-department",
        question: "Active headcount (still employed on 2025-12-31) by department, largest first.",
        sql: "SELECT d.name, COUNT(*) AS headcount FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.termination_date IS NULL GROUP BY d.department_id, d.name ORDER BY headcount DESC, d.department_id",
        answer: headcount,
      },
      {
        id: "attrition-2025-by-department",
        question:
          "2025 attrition by department: leavers in 2025 divided by everyone employed at any point in 2025, as a percentage with one decimal, highest first.",
        sql: `SELECT d.name, COUNT(*) FILTER (WHERE e.termination_date IS NOT NULL) AS leavers, COUNT(*) AS employees, ${pct("e.termination_date IS NOT NULL")} AS attrition_pct FROM employees e JOIN departments d ON d.department_id = e.department_id WHERE e.hire_date <= DATE '2025-12-31' AND (e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01') GROUP BY d.department_id, d.name ORDER BY attrition_pct DESC, d.department_id`,
        answer: attrition,
      },
      {
        id: "current-salary-by-department",
        question: "Average current annual salary of active employees by department (latest salary_history row per employee), highest first.",
        sql: "WITH latest AS (SELECT DISTINCT ON (employee_id) employee_id, annual_salary FROM salary_history ORDER BY employee_id, effective_date DESC) SELECT d.name, COUNT(*) AS employees, AVG(l.annual_salary)::numeric(12,2) AS avg_salary FROM latest l JOIN employees e ON e.employee_id = l.employee_id JOIN departments d ON d.department_id = e.department_id WHERE e.termination_date IS NULL GROUP BY d.department_id, d.name ORDER BY avg_salary DESC, d.department_id",
        answer: avgSalary,
      },
      {
        id: "voluntary-attrition-by-rating",
        question:
          "Of the employees reviewed for 2024 who were still employed on 2025-01-01, how many left voluntarily in 2025, by 2024 rating band (Deferred, High 4-5, Mid 3, Low 1-2)?",
        sql: `SELECT CASE WHEN r.rating IS NULL THEN 'Deferred' WHEN r.rating >= 4 THEN 'High (4-5)' WHEN r.rating = 3 THEN 'Mid (3)' ELSE 'Low (1-2)' END AS band, COUNT(*) AS employees, COUNT(*) FILTER (WHERE e.termination_reason = 'Voluntary') AS voluntary_leavers, ${pct("e.termination_reason = 'Voluntary'")} AS voluntary_pct FROM performance_reviews r JOIN employees e ON e.employee_id = r.employee_id WHERE r.review_year = 2024 AND (e.termination_date IS NULL OR e.termination_date >= DATE '2025-01-01') GROUP BY band ORDER BY band`,
        answer: bandRows,
      },
    ],
  };
}

/** Registry hook: every generator module exports `generate()` (the dataset test discovers generators by file name). */
export const generate = (): DatasetDoc => generateHr();
