import { defineConceptNote } from "../../../lib/klib/types";

/**
 * C4 (devtools). Strategy-level entry point; Daily d061/d062/e138 teach pytest hands-on.
 * Executed examples use the stdlib unittest with a tiny runner (deterministic output, no timings).
 */
export default defineConceptNote({
  version: 1,
  id: "dev-testing-strategy",
  subject: "devtools",
  category: "Testing",
  title: "Testing strategy: unit, integration, API and end-to-end tests",
  difficulty: "Intermediate",
  summary: "A testing strategy decides what to test at which level: many fast unit tests for logic, fewer integration tests against real databases, API tests over HTTP, and a handful of end-to-end tests, with fixtures and throwaway test databases keeping every test independent.",
  keywords: ["testing strategy", "unit test", "integration test", "api test", "end-to-end test", "test pyramid", "fixture", "test database", "mock", "test double", "pytest", "unittest", "flaky test"],
  tags: ["testing", "pytest", "quality"],
  estMinutes: 20,
  topics: ["dev-testing"],
  prerequisites: ["day:d061"],
  related: ["day:d062", "day:e138", "klib:dev-ci-cd", "klib:dev-fastapi", "klib:dev-backend-architecture", "klib:api-http-fundamentals"],
  status: "published",

  learn: [
    "What unit, integration, API and end-to-end tests each prove, and what each one costs.",
    "How the test pyramid guides how many tests to write at each level.",
    "How fixtures and throwaway test databases keep tests isolated and repeatable.",
    "When to use a test double (mock, fake, stub) and when to use the real dependency.",
  ],
  definition:
    "A **testing strategy** is the deliberate choice of which behaviour is checked at which level. **Unit tests** check one function or class in isolation. **Integration tests** check that your code works with a real dependency, such as a database. **API tests** call the running service over HTTP and check status codes, headers and bodies. **End-to-end (E2E) tests** drive the whole system as a user would. **Fixtures** prepare and clean up what a test needs, such as a fresh **test database**.",
  why:
    "Tests exist to let you change code with confidence. Only unit tests, and you miss broken SQL, wrong column names and misconfigured routes. Only end-to-end tests, and the suite is slow, flaky and points at no particular cause. A strategy spreads tests so most failures are caught quickly and cheaply, the expensive tests cover the critical paths, and every test can run in any order on any machine, including CI.",
  analogy:
    "Building a car: test each part on the bench (unit), test the engine bolted to the gearbox (integration), test the controls from the driver's seat (API), and take a few full test drives (end-to-end). You would not find a faulty spark plug by test-driving alone.",
  howItWorks: [
    {
      heading: "The levels",
      blocks: [
        { type: "bullets", items: [
          "**Unit**: pure logic (parsing, calculations, validation). No network, disk or database. Milliseconds each; write many.",
          "**Integration**: your repository code against a real database engine, your code against a real message queue or file system. Catches wrong SQL, constraints, transactions, serialization.",
          "**API / contract**: start the service (or an in-process test client) and send real HTTP requests. Checks routing, validation (422), status codes, auth and response shape.",
          "**End-to-end**: a browser or client drives the deployed system through a user journey. Slowest and most brittle; keep to the critical paths (sign-in, checkout).",
        ] },
      ],
    },
    {
      heading: "The test pyramid",
      blocks: [
        { type: "prose", md: "Many unit tests at the base, fewer integration and API tests in the middle, a few end-to-end tests at the top. Moving up, each test gives more confidence that the parts fit together but runs slower, fails for more reasons and is harder to debug. The pyramid is a guide, not a quota: a thin CRUD service may need more integration tests than unit tests, because its risk is in the SQL." },
      ],
    },
    {
      heading: "Fixtures and test databases",
      blocks: [
        { type: "prose", md: "A **fixture** is setup and teardown shared by tests: pytest's `@pytest.fixture` (with `yield` for clean-up), or `setUp`/`tearDown` in unittest. For databases, each test gets a known starting state: a fresh schema, a transaction rolled back after the test, or a throwaway database in a container (CI service containers, Testcontainers). Tests must never point at production or depend on each other's leftovers." },
        { type: "callout", tone: "warning", title: "Same engine as production", md: "Testing PostgreSQL code against SQLite misses differences in types, functions, constraints and locking. Use the production engine for integration tests; SQLite in the example below only keeps the demo self-contained." },
      ],
    },
    {
      heading: "Test doubles",
      blocks: [
        { type: "prose", md: "A **test double** stands in for a dependency: a **stub** returns canned answers, a **fake** is a working lightweight implementation (an in-memory repository), a **mock** also records how it was called. Use them for things that are slow, costly or uncontrollable (payment providers, email, the clock, randomness). Do not mock the thing you are trying to test, and do not mock your own database in an integration test." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "The test pyramid",
        desc: "From top to bottom: a few end-to-end tests, then API tests, then integration tests, then many unit tests at the base. Moving up: more confidence that parts fit together, but slower, more brittle and costlier. Moving down: faster, more precise failures.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "e2e", label: "End-to-end: a few", sub: "whole system, user journeys", tone: "warning", shape: "pill" },
          { id: "api", label: "API tests: some", sub: "HTTP in, status + JSON out", tone: "advanced" },
          { id: "integ", label: "Integration tests: more", sub: "real database, queue, files", tone: "definition" },
          { id: "unit", label: "Unit tests: many", sub: "pure logic, milliseconds", tone: "result" },
        ],
        edges: [
          { from: "e2e", to: "api", label: "faster, more precise" },
          { from: "api", to: "integ", label: "faster, more precise" },
          { from: "integ", to: "unit", label: "faster, more precise" },
        ],
        steps: [
          { label: "Base: many fast unit tests for logic", show: ["unit"] },
          { label: "Middle: integration tests with real dependencies", show: ["integ"] },
          { label: "Upper middle: API tests over HTTP", show: ["api"] },
          { label: "Top: a few end-to-end journeys", show: ["e2e"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "What each level proves",
      columns: [{ title: "Unit", tone: "result" }, { title: "Integration", tone: "definition" }, { title: "API", tone: "advanced" }, { title: "End-to-end", tone: "warning" }],
      rows: [
        { label: "Scope", cells: ["One function or class", "Code + one real dependency", "Running service over HTTP", "Whole deployed system"] },
        { label: "Catches", cells: ["Logic and edge cases", "SQL, constraints, serialization", "Routing, validation, status codes, auth", "Broken user journeys, wiring"] },
        { label: "Speed", cells: ["Fastest", "Slower", "Slower", "Slowest"] },
        { label: "Flakiness risk", cells: ["Lowest", "Low with isolated data", "Low to medium", "Highest"] },
        { label: "Needs", cells: ["Nothing external", "Test database / container", "Server or test client", "Full environment, browser"] },
      ],
    },
  ],
  examples: [
    {
      title: "Unit tests and an integration test with a throwaway database",
      lang: "python",
      code: `import sqlite3
import unittest

def apply_discount(total, percent):
    if not 0 <= percent <= 100:
        raise ValueError("percent must be between 0 and 100")
    return round(total * (100 - percent) / 100, 2)

class OrderRepo:
    def __init__(self, conn):
        self.conn = conn
    def add(self, customer, total):
        self.conn.execute("INSERT INTO orders (customer, total) VALUES (?, ?)", (customer, total))
    def total_for(self, customer):
        sql = "SELECT COALESCE(SUM(total), 0) FROM orders WHERE customer = ?"
        return self.conn.execute(sql, (customer,)).fetchone()[0]

class DiscountUnitTests(unittest.TestCase):
    def test_applies_percentage(self):
        self.assertEqual(apply_discount(80.0, 25), 60.0)
    def test_rejects_out_of_range(self):
        with self.assertRaises(ValueError):
            apply_discount(80.0, 120)

class OrderRepoIntegrationTests(unittest.TestCase):
    def setUp(self):  # fixture: a fresh throwaway database for every test
        self.conn = sqlite3.connect(":memory:")
        self.conn.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total REAL NOT NULL)")
        self.repo = OrderRepo(self.conn)
    def tearDown(self):
        self.conn.close()
    def test_sums_only_that_customer(self):
        self.repo.add("asha", 20.0)
        self.repo.add("asha", 5.5)
        self.repo.add("ben", 99.0)
        self.assertEqual(self.repo.total_for("asha"), 25.5)
    def test_unknown_customer_is_zero(self):
        self.assertEqual(self.repo.total_for("nobody"), 0)

class Report(unittest.TestResult):  # tiny runner: one line per test, no timings
    def addSuccess(self, test):
        super().addSuccess(test); print("PASS ", test.id().split(".", 1)[1])
    def addFailure(self, test, err):
        super().addFailure(test, err); print("FAIL ", test.id().split(".", 1)[1])
    def addError(self, test, err):
        super().addError(test, err); print("ERROR", test.id().split(".", 1)[1])

loader = unittest.TestLoader()
suite = unittest.TestSuite(loader.loadTestsFromTestCase(c) for c in (DiscountUnitTests, OrderRepoIntegrationTests))
result = Report()
suite.run(result)
print(f"{result.testsRun} run, {len(result.failures)} failed, {len(result.errors)} errors")`,
      run: "cpython",
      output: {
        kind: "text",
        text: `PASS  DiscountUnitTests.test_applies_percentage
PASS  DiscountUnitTests.test_rejects_out_of_range
PASS  OrderRepoIntegrationTests.test_sums_only_that_customer
PASS  OrderRepoIntegrationTests.test_unknown_customer_is_zero
4 run, 0 failed, 0 errors`,
      },
      walkthrough: [
        { lines: [4, 7], md: "Pure logic: the natural target for unit tests." },
        { lines: [9, 16], md: "A repository: data-access code whose correctness depends on real SQL, so it gets integration tests." },
        { lines: [18, 23], md: "Unit tests: the happy path and the error path (`assertRaises`). No database, no I/O." },
        { lines: [25, 31], md: "The fixture: `setUp` creates a brand-new in-memory database and schema before **each** test and `tearDown` closes it, so tests cannot leak data into each other." },
        { lines: [32, 38], md: "Integration tests arrange data, act through the repository and assert on the result, including the edge case where `SUM` over no rows is `NULL` and `COALESCE` turns it into 0." },
        { lines: [40, 51], md: "A minimal runner that prints one line per test, so the output is deterministic (pytest would discover and run the same tests with `python -m pytest`)." },
      ],
    },
    {
      title: "An API test against a real local HTTP server",
      lang: "python",
      code: `import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import urlopen

ITEMS = {"1": {"id": 1, "name": "Kettle"}}

class ItemsHandler(BaseHTTPRequestHandler):  # the API under test
    def do_GET(self):
        parts = self.path.strip("/").split("/")
        item = ITEMS.get(parts[1]) if len(parts) == 2 and parts[0] == "items" else None
        body = json.dumps(item or {"detail": "Not Found"}).encode()
        self.send_response(200 if item else 404)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *args):  # keep test output quiet
        pass

class ItemsApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):  # start a real server on a free local port
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), ItemsHandler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"
    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
    def test_get_existing_item(self):
        with urlopen(f"{self.base}/items/1") as resp:
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.headers["Content-Type"], "application/json")
            self.assertEqual(json.load(resp), {"id": 1, "name": "Kettle"})
    def test_missing_item_is_404(self):
        with self.assertRaises(HTTPError) as caught:
            urlopen(f"{self.base}/items/99")
        with caught.exception as resp:
            self.assertEqual(resp.code, 404)
            self.assertEqual(json.load(resp), {"detail": "Not Found"})

result = unittest.TestResult()
unittest.defaultTestLoader.loadTestsFromTestCase(ItemsApiTests).run(result)
print("tests run:", result.testsRun)
print("failures:", len(result.failures), "errors:", len(result.errors))
print("OK" if result.wasSuccessful() else "FAILED")`,
      run: "cpython",
      output: {
        kind: "text",
        text: `tests run: 2
failures: 0 errors: 0
OK`,
      },
      walkthrough: [
        { lines: [8, 21], md: "A tiny JSON API built on the standard library stands in for your service: `GET /items/1` returns the item, anything else a 404 with a JSON error body." },
        { lines: [24, 28], md: "Class-level fixture: start one real HTTP server for the test class on port 0, which asks the OS for any free port, so tests never clash with other services." },
        { lines: [29, 32], md: "Stop and close the server after the class, even if tests failed." },
        { lines: [33, 37], md: "The API test speaks HTTP: it checks the status code, the `Content-Type` header and the decoded body, the same things a client relies on." },
        { lines: [38, 43], md: "Error paths are part of the contract: `urlopen` raises `HTTPError` for 404, whose body is still readable JSON." },
        { lines: [45, 49], md: "Run the class and print a deterministic summary. With FastAPI the same tests would usually use its `TestClient` instead of a socket." },
      ],
    },
    {
      title: "The same ideas in pytest: a fixture with teardown and parametrize",
      lang: "python",
      code: `import sqlite3
import pytest
from shop.discounts import apply_discount
from shop.repo import OrderRepo

@pytest.fixture
def repo():
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, total REAL)")
    yield OrderRepo(conn)          # the test runs here
    conn.close()                   # teardown, even if the test failed

@pytest.mark.parametrize("total, percent, expected", [(80.0, 25, 60.0), (80.0, 0, 80.0), (80.0, 100, 0.0)])
def test_apply_discount(total, percent, expected):
    assert apply_discount(total, percent) == expected

def test_total_for_customer(repo):
    repo.add("asha", 20.0)
    assert repo.total_for("asha") == 20.0`,
      run: "none",
      outputNote: "Illustrative: imports a `shop` package that exists only in a real project. Save as `tests/test_shop.py` next to that package and run `python -m pytest -q`. Daily d061 and d062 run pytest examples step by step.",
      walkthrough: [
        { lines: [6, 11], md: "A pytest fixture: code before `yield` is setup, the yielded value is injected into tests that name `repo` as a parameter, and code after `yield` is teardown." },
        { lines: [13, 15], md: "`parametrize` turns one test into three cases, each reported separately." },
        { lines: [17, 19], md: "Requesting the fixture by parameter name gives each test its own fresh database." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Tests that depend on each other's data",
      wrong: { md: "`test_create_user` inserts a row and `test_list_users` expects to find it." },
      right: { md: "Each test arranges its own data through a fixture and starts from a clean state." },
      why: "Order-dependent tests fail when run alone, in parallel or in a different order, and the failure points at the wrong test.",
    },
    {
      title: "Mocking the database in a data-access test",
      wrong: { lang: "python", code: "repo.conn = Mock()\nrepo.conn.execute.return_value.fetchone.return_value = (25.5,)\nassert repo.total_for(\"asha\") == 25.5" },
      right: { md: "Run the repository against a real test database with real rows, as in the integration example." },
      why: "The mock returns whatever you told it, so the test passes even if the SQL is wrong. It only checks that a method was called.",
    },
    {
      title: "Only end-to-end tests",
      wrong: { md: "A suite of browser tests for every rule, run for an hour before each release." },
      right: { md: "Push rules down to unit tests, data access to integration tests, and keep a few E2E journeys." },
      why: "E2E tests are slow and flaky and a failure rarely says which part broke; feedback arrives too late to be useful.",
    },
    {
      title: "Running tests against a shared or production database",
      wrong: { lang: "text", code: "DATABASE_URL=postgresql://app@prod-db:5432/shop python -m pytest" },
      right: { lang: "text", code: "DATABASE_URL=postgresql://postgres:test@localhost:5432/test_shop python -m pytest   # throwaway container" },
      why: "Tests create and delete data; against shared databases they corrupt real data and fail because of other people's changes.",
    },
  ],
  whenToUse: [
    "Unit tests for every non-trivial rule, calculation, parser and validator.",
    "Integration tests for every query and repository method, against the same database engine as production.",
    "API tests for each endpoint's success, validation-error, not-found and auth cases.",
    "End-to-end tests for the few journeys whose failure would be most costly.",
  ],
  whenNotToUse: [
    "Do not unit-test trivial code (getters, framework configuration) just to raise a coverage number.",
    "Do not use mocks where a fast real dependency exists (an in-process database container, a local server); reserve doubles for slow, costly or uncontrollable services.",
  ],
  interview: [
    { q: "What is the difference between unit and integration tests?", a: "A unit test checks one piece of logic in isolation, without I/O, and runs in milliseconds. An integration test checks that your code works with a real dependency such as a database or queue, catching wrong SQL, constraints and serialization issues that unit tests cannot.", level: "Beginner" },
    { q: "Explain the test pyramid.", a: "Many fast unit tests at the base, fewer integration and API tests in the middle, a few end-to-end tests at the top. Higher levels give more confidence that parts fit together but are slower, more brittle and harder to debug, so most checks belong lower down.", level: "Beginner" },
    { q: "How do you test code that uses a database?", a: "Run integration tests against the same engine as production in a throwaway instance (CI service container or Testcontainers), create the schema with the real migrations, give each test a clean state via fixtures (fresh schema or a rolled-back transaction), and never point tests at shared databases.", level: "Intermediate" },
    { q: "When would you use a mock?", a: "For dependencies that are slow, costly, nondeterministic or outside your control: third-party APIs, payment, email, time, randomness. Not for the code under test, and not for your own database in tests whose purpose is to check queries.", level: "Intermediate" },
    { q: "What makes a test flaky, and how do you fix it?", a: "Shared state between tests, timing assumptions (sleeps, races), real network calls, dependence on the current time or random values, and test order. Fix with isolated fixtures, waiting on conditions instead of sleeping, controlling time and randomness, and local doubles for external services.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:d061", label: "Daily d061: testing Python with pytest", href: "/daily/day/61" },
    { entryId: "day:d062", label: "Daily d062: pytest fixtures, parametrisation and test design", href: "/daily/day/62" },
    { entryId: "day:e138", label: "Daily e138: testing pipelines with pytest (integration tests with a temporary database)", href: "/daily/engineer/day/138" },
  ],
  practice: [
    { kind: "daily", ref: "d062", href: "/daily/day/62", label: "Daily d062: pytest fixtures and parametrisation" },
    { kind: "daily", ref: "e138", href: "/daily/engineer/day/138", label: "Daily e138: testing pipelines with pytest" },
    { kind: "python-exercise", ref: "custom-exception-hierarchy", href: "/practice/python/custom-exception-hierarchy", label: "Python: custom exception hierarchy (testable error paths)" },
  ],
  revision: [
    "Unit = logic in isolation; integration = code + real dependency; API = HTTP contract; E2E = whole system.",
    "Pyramid: many unit, fewer integration/API, few E2E.",
    "Fixtures give every test a clean, known state; tests never depend on each other.",
    "Integration tests use the production database engine in a throwaway instance, never a shared one.",
    "Doubles for slow/costly/uncontrollable services, not for the code or SQL under test.",
  ],
  keyTerms: [
    { term: "Fixture", md: "Reusable setup (and teardown) that provides a test with what it needs." },
    { term: "Test double", md: "A stand-in for a real dependency: stub, fake, mock or spy." },
    { term: "Flaky test", md: "A test that sometimes passes and sometimes fails without any code change." },
    { term: "Arrange-act-assert", md: "Test structure: set up data, perform the action, check the outcome." },
  ],
  references: [
    "Python documentation: unittest (Unit testing framework)",
    "pytest documentation: How to use fixtures; How to parametrize",
    "Martin Fowler: The Practical Test Pyramid (Ham Vocke); Mocks Aren't Stubs",
    "FastAPI documentation: Testing",
  ],
});
