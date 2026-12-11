import { defineConceptNote } from "../../../lib/klib/types";

/**
 * C4 (devtools). FastAPI is not installed in the checking interpreter (.venv-daily), so FastAPI code is illustrative;
 * the pydantic parts (what FastAPI uses for validation and schemas) are executed.
 */
export default defineConceptNote({
  version: 1,
  id: "dev-fastapi",
  subject: "devtools",
  category: "Web frameworks",
  title: "FastAPI fundamentals: routes, parameters, validation and docs",
  difficulty: "Intermediate",
  summary: "FastAPI turns type-hinted Python functions into HTTP endpoints: path and query parameters and request bodies are parsed and validated with pydantic, and the same types generate interactive OpenAPI documentation.",
  keywords: ["fastapi", "path parameter", "query parameter", "request body", "pydantic", "validation", "422", "openapi", "swagger ui", "depends", "dependency injection", "uvicorn", "asgi"],
  tags: ["fastapi", "python", "api", "backend"],
  estMinutes: 22,
  topics: ["dev-fastapi-fundamentals"],
  prerequisites: ["klib:api-http-fundamentals", "note:python-functions"],
  related: ["klib:api-status-codes", "klib:api-rest-architecture", "klib:dev-backend-architecture", "klib:dev-testing-strategy", "note:python-api-integration"],
  status: "published",
  covers: { notes: ["python-api-integration"] },

  learn: [
    "How a decorated function becomes a route, and how FastAPI decides what is a path parameter, a query parameter or a request body.",
    "How pydantic models validate and convert input, and what the automatic 422 response looks like.",
    "Where the automatic OpenAPI schema and the `/docs` page come from.",
    "How `Depends` injects shared pieces (a database session, the current user) and why that helps testing.",
  ],
  definition:
    "**FastAPI** is a Python web framework for building HTTP APIs on the **ASGI** standard. You declare an endpoint as a function decorated with an HTTP method and path (`@app.get(\"/items/{item_id}\")`). FastAPI reads the function's **type hints** to parse and validate inputs with **pydantic**, serializes the return value to JSON, and generates an **OpenAPI** description of every endpoint, served as interactive docs at `/docs`.",
  why:
    "Without a framework, every endpoint repeats the same chores: pull values out of the URL and body, convert strings to numbers, reject bad input with a clear error, turn objects into JSON, and keep separate API documentation in sync. FastAPI derives all of these from one declaration (the function signature), so validation, conversion and docs cannot drift apart from the code.",
  analogy:
    "The function signature is a form with labelled, typed boxes. FastAPI is the clerk who checks every box before the request reaches you and hands back a list of exactly which boxes were wrong, and the blank form itself is published as the documentation.",
  howItWorks: [
    {
      heading: "Where each parameter comes from",
      blocks: [
        { type: "bullets", items: [
          "**Path parameter**: its name appears in the path template (`/items/{item_id}`). Always required.",
          "**Query parameter**: a simple-typed function parameter that is not in the path (`?limit=10`). Required unless it has a default; `str | None = None` makes it optional.",
          "**Request body**: a parameter typed as a pydantic `BaseModel`; the JSON body is parsed into it.",
          "Extra sources are explicit: `Header()`, `Cookie()`, `Form()`, `File()`; `Query()` and `Path()` add constraints such as `ge=1` or `max_length=50`.",
        ] },
        { type: "callout", tone: "warning", title: "Route order", md: "Routes are matched in the order they are declared. Declare `/users/me` before `/users/{user_id}`, or `me` is captured as a user id (and fails integer validation)." },
      ],
    },
    {
      heading: "Validation and conversion",
      blocks: [
        { type: "prose", md: "Every input is converted to the declared type: the path segment `\"42\"` becomes the integer `42`. If conversion or a constraint fails, the function is **not called**; FastAPI responds `422 Unprocessable Content` with a `detail` list. Each item names the `loc` (where: `path`, `query` or `body`, then the field), the error `type`, a human `msg` and the rejected `input`." },
        { type: "prose", md: "Output goes the other way: the return value (a dict, a model, a list) is encoded to JSON. `response_model` (or a return annotation) filters and documents the response, so a `UserOut` model can drop a password hash that the database object carries." },
      ],
    },
    {
      heading: "OpenAPI and the docs pages",
      blocks: [
        { type: "prose", md: "At start-up FastAPI walks all routes and builds an OpenAPI document: paths, methods, parameters, and JSON Schemas generated from the pydantic models. It is served at `/openapi.json`; `/docs` (Swagger UI) and `/redoc` render it. Clients and SDKs can be generated from the same document." },
      ],
    },
    {
      heading: "Dependencies with Depends",
      blocks: [
        { type: "prose", md: "A parameter declared as `db = Depends(get_db)` asks FastAPI to call `get_db` for each request and pass its result in. Dependencies can have their own parameters and dependencies, and a dependency written as a generator (`yield`) runs clean-up code after the response, for example closing a database session. In tests, `app.dependency_overrides[get_db] = fake_db` swaps the real resource for a test one." },
        { type: "callout", tone: "tip", title: "def or async def", md: "Use `async def` only when the body awaits async libraries. A plain `def` endpoint is run in a thread pool, so blocking calls (a synchronous database driver) do not block the event loop. Blocking calls inside `async def` do." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "What happens to one FastAPI request",
        desc: "The client sends GET /items/42?verbose=true to the ASGI server uvicorn. FastAPI matches the route, validates path and query values with pydantic, resolves dependencies, calls the endpoint function, then serializes the result to JSON and returns 200. If validation fails, FastAPI returns 422 without calling the function.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Client" },
          { id: "server", label: "uvicorn (ASGI server)" },
          { id: "fastapi", label: "FastAPI routing + pydantic" },
          { id: "endpoint", label: "Your endpoint function" },
        ],
        nodes: [
          { id: "send", label: "GET /items/42?verbose=true", lane: "client", shape: "actor" },
          { id: "asgi", label: "HTTP to ASGI call", lane: "server" },
          { id: "match", label: "Match route /items/{item_id}", lane: "fastapi", tone: "definition" },
          { id: "validate", label: "Validate: item_id int, verbose bool", lane: "fastapi", tone: "definition", shape: "diamond" },
          { id: "deps", label: "Resolve Depends(...)", lane: "fastapi", tone: "advanced" },
          { id: "call", label: "read_item(item_id=42, verbose=True)", lane: "endpoint", tone: "result" },
          { id: "json", label: "Serialize return value to JSON", lane: "fastapi" },
          { id: "err", label: "422 with detail list", lane: "fastapi", tone: "warning", shape: "note" },
        ],
        edges: [
          { from: "send", to: "asgi", kind: "message", label: "request" },
          { from: "asgi", to: "match", kind: "message" },
          { from: "match", to: "validate" },
          { from: "validate", to: "deps", label: "valid" },
          { from: "validate", to: "err", label: "invalid", tone: "warning", style: "dashed" },
          { from: "deps", to: "call", kind: "message" },
          { from: "call", to: "json", kind: "return", label: "dict / model" },
          { from: "json", to: "send", kind: "return", label: "200 application/json" },
        ],
        steps: [
          { label: "Step 1: the ASGI server hands the request to FastAPI", show: ["send", "asgi", "match"] },
          { label: "Step 2: inputs are converted and validated from the type hints", show: ["validate", "err"] },
          { label: "Step 3: dependencies are resolved and your function runs", show: ["deps", "call"] },
          { label: "Step 4: the result is serialized and returned", show: ["json"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "How FastAPI classifies a function parameter",
      columns: [{ title: "Declared as", tone: "definition" }, { title: "Read from", tone: "result" }, { title: "Required?", tone: "advanced" }],
      rows: [
        { label: "`item_id: int` with `{item_id}` in the path", cells: ["`item_id: int`", "URL path segment", "Always"] },
        { label: "`limit: int = 10`", cells: ["simple type, not in path", "query string `?limit=`", "No (default 10)"] },
        { label: "`q: str | None = None`", cells: ["optional simple type", "query string `?q=`", "No"] },
        { label: "`order: OrderIn`", cells: ["pydantic model", "JSON request body", "Yes, unless it has a default"] },
        { label: "`db = Depends(get_db)`", cells: ["dependency", "result of calling `get_db`", "Provided by FastAPI"] },
      ],
    },
  ],
  syntax: {
    lang: "python",
    template: "@app.{method}(\"{path}\", status_code={code}, response_model={Out})\ndef {name}({path_params}, {query_params}, {body}, {deps}):\n    return {result}",
    parts: [
      { key: "method", label: "HTTP method", md: "`get`, `post`, `put`, `patch`, `delete`." },
      { key: "path", label: "path template", md: "Literal segments plus `{name}` placeholders for path parameters." },
      { key: "code", label: "status_code", md: "Success status, e.g. `201` for a create.", optional: true },
      { key: "Out", label: "response_model", md: "Model used to filter, validate and document the response.", optional: true, tone: "advanced" },
      { key: "path_params", label: "path params", md: "Typed parameters whose names match `{placeholders}`." },
      { key: "query_params", label: "query params", md: "Other simple-typed parameters; defaults make them optional.", optional: true },
      { key: "body", label: "body", md: "A pydantic model parameter, parsed from JSON.", optional: true },
      { key: "deps", label: "dependencies", md: "`x = Depends(func)` for shared resources.", optional: true, tone: "advanced" },
      { key: "result", label: "return value", md: "A dict, model or list; encoded as JSON.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "A small FastAPI app: path, query, body, errors and a dependency",
      lang: "python",
      code: `from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel, Field

app = FastAPI(title="Shop API")
ITEMS = {1: {"id": 1, "name": "Kettle", "price": 24.5}}

class ItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    price: float = Field(gt=0)

def get_store():          # a dependency; in a real app: a database session
    return ITEMS

@app.get("/items")
def list_items(limit: int = Query(10, ge=1, le=100), store: dict = Depends(get_store)):
    return list(store.values())[:limit]

@app.get("/items/{item_id}")
def read_item(item_id: int, store: dict = Depends(get_store)):
    if item_id not in store:
        raise HTTPException(status_code=404, detail="Item not found")
    return store[item_id]

@app.post("/items", status_code=201)
def create_item(item: ItemIn, store: dict = Depends(get_store)):
    new_id = max(store) + 1
    store[new_id] = {"id": new_id, **item.model_dump()}
    return store[new_id]`,
      run: "none",
      outputNote: "Illustrative: FastAPI is not installed in the interpreter DataForge uses to check examples. To run it: `pip install \"fastapi[standard]\"`, save as `main.py`, then `fastapi dev main.py` (or `uvicorn main:app --reload`) and open http://127.0.0.1:8000/docs.",
      walkthrough: [
        { lines: [1, 5], md: "Create the application object and an in-memory store standing in for a database." },
        { lines: [7, 9], md: "`ItemIn` is the request-body schema: a non-empty name up to 50 characters and a positive price." },
        { lines: [11, 12], md: "`get_store` is a dependency. Endpoints ask for it with `Depends`, and tests can override it." },
        { lines: [14, 16], md: "`limit` is not in the path, so it is a query parameter; `Query(10, ge=1, le=100)` gives a default and bounds. `?limit=0` is rejected with 422." },
        { lines: [18, 22], md: "`item_id` matches `{item_id}`, so it is a path parameter converted to `int`. A missing item raises `HTTPException`, which becomes a 404 JSON response." },
        { lines: [24, 28], md: "A pydantic-typed parameter is read from the JSON body. `status_code=201` documents and returns Created." },
      ],
    },
    {
      title: "Calling it: success, not found and a validation error",
      lang: "http",
      code: `GET /items/1 HTTP/1.1
Host: 127.0.0.1:8000

HTTP/1.1 200 OK
content-type: application/json

{"id":1,"name":"Kettle","price":24.5}

GET /items/abc HTTP/1.1
Host: 127.0.0.1:8000

HTTP/1.1 422 Unprocessable Content
content-type: application/json

{"detail":[{"type":"int_parsing","loc":["path","item_id"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"abc"}]}

GET /items/99 HTTP/1.1
Host: 127.0.0.1:8000

HTTP/1.1 404 Not Found
content-type: application/json

{"detail":"Item not found"}`,
      run: "none",
      outputNote: "Illustrative request/response pairs for the app above (headers shortened). The 422 body shape is FastAPI's default with pydantic v2; the reason phrase may read \"Unprocessable Entity\" on older servers. The pydantic error fields are verified in the next example.",
      walkthrough: [
        { lines: [1, 7], md: "A valid path value: the function runs and its dict is returned as JSON with 200." },
        { lines: [9, 15], md: "`abc` cannot become an `int`, so FastAPI answers 422 before `read_item` runs. `loc` says where the problem is: the `item_id` **path** parameter." },
        { lines: [17, 23], md: "The input is valid but the item does not exist: the function raised `HTTPException(404)`." },
      ],
    },
    {
      title: "The validation FastAPI relies on, executed with pydantic",
      lang: "python",
      code: `from pydantic import BaseModel, Field, ValidationError

class OrderIn(BaseModel):
    customer_id: int
    quantity: int = Field(gt=0, le=100)
    note: str | None = None

order = OrderIn.model_validate({"customer_id": "42", "quantity": 3})
print(repr(order))
print(order.model_dump())

try:
    OrderIn.model_validate({"customer_id": "abc", "quantity": 0})
except ValidationError as exc:
    for err in exc.errors():
        print(err["loc"], err["type"], "|", err["msg"])`,
      run: "cpython",
      output: {
        kind: "text",
        text: `OrderIn(customer_id=42, quantity=3, note=None)
{'customer_id': 42, 'quantity': 3, 'note': None}
('customer_id',) int_parsing | Input should be a valid integer, unable to parse string as an integer
('quantity',) greater_than | Input should be greater than 0`,
      },
      walkthrough: [
        { lines: [3, 6], md: "The same kind of model you would use as a FastAPI request body: two required integers (one bounded) and an optional note." },
        { lines: [8, 10], md: "The JSON-style string `\"42\"` is converted to the integer `42` (pydantic's default lax mode); the missing `note` takes its default." },
        { lines: [12, 16], md: "Both problems are reported at once, each with a location and a machine-readable type. FastAPI puts exactly these entries in the 422 `detail` list, prefixing `loc` with `body`." },
      ],
    },
    {
      title: "Where the /docs schema comes from",
      lang: "python",
      code: `import json
from pydantic import BaseModel, Field

class OrderIn(BaseModel):
    customer_id: int
    quantity: int = Field(gt=0, le=100)
    note: str | None = None

print(json.dumps(OrderIn.model_json_schema(), indent=2))`,
      run: "cpython",
      output: {
        kind: "text",
        text: `{
  "properties": {
    "customer_id": {
      "title": "Customer Id",
      "type": "integer"
    },
    "quantity": {
      "exclusiveMinimum": 0,
      "maximum": 100,
      "title": "Quantity",
      "type": "integer"
    },
    "note": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "null"
        }
      ],
      "default": null,
      "title": "Note"
    }
  },
  "required": [
    "customer_id",
    "quantity"
  ],
  "title": "OrderIn",
  "type": "object"
}`,
      },
      walkthrough: [
        { lines: [4, 7], md: "The model is the single declaration of the data shape." },
        { lines: [9, 9], md: "`model_json_schema()` produces a JSON Schema: types, the `gt`/`le` constraints as `exclusiveMinimum`/`maximum`, the optional note as string-or-null, and the `required` list. FastAPI places schemas like this under `components.schemas` in `/openapi.json`, which `/docs` renders." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Declaring a fixed path after a parameterized one",
      wrong: { lang: "python", code: "@app.get(\"/users/{user_id}\")\ndef read_user(user_id: int): ...\n\n@app.get(\"/users/me\")\ndef read_me(): ..." },
      right: { lang: "python", code: "@app.get(\"/users/me\")\ndef read_me(): ...\n\n@app.get(\"/users/{user_id}\")\ndef read_user(user_id: int): ..." },
      why: "The first matching route wins. `/users/me` matches `/users/{user_id}` first and fails with 422 because `me` is not an integer.",
    },
    {
      title: "Validating by hand inside the endpoint",
      wrong: { lang: "python", code: "@app.post(\"/orders\")\ndef create(payload: dict):\n    if \"quantity\" not in payload or int(payload[\"quantity\"]) <= 0:\n        return {\"error\": \"bad quantity\"}" },
      right: { lang: "python", code: "class OrderIn(BaseModel):\n    quantity: int = Field(gt=0)\n\n@app.post(\"/orders\", status_code=201)\ndef create(order: OrderIn): ..." },
      why: "Hand-written checks return 200 with an error body, miss cases (a non-numeric string raises 500), and are invisible in the OpenAPI docs. A model rejects bad input with a proper 422 and documents the rules.",
    },
    {
      title: "Blocking calls inside async def",
      wrong: { lang: "python", code: "@app.get(\"/report\")\nasync def report():\n    rows = sync_db.execute(\"SELECT ...\")  # blocks the event loop\n    return rows" },
      right: { lang: "python", code: "@app.get(\"/report\")\ndef report():\n    rows = sync_db.execute(\"SELECT ...\")  # runs in the thread pool\n    return rows" },
      why: "An `async def` endpoint runs on the event loop; a blocking call stalls every other request on that worker. Plain `def` endpoints are run in a thread pool.",
    },
    {
      title: "Returning internal fields",
      wrong: { md: "Returning the database user object directly, including `password_hash`." },
      right: { md: "Declare `response_model=UserOut` (or a return type) with only public fields." },
      why: "Whatever the function returns is serialized; the response model is the filter and the documentation.",
    },
  ],
  whenToUse: [
    "JSON APIs in Python where you want validation, typed parameters and OpenAPI docs from one declaration.",
    "Serving data or a model to other services, with a schema clients can generate code from.",
    "Projects that already use type hints and pydantic models for their data.",
  ],
  whenNotToUse: [
    "Server-rendered websites with forms, admin pages and an ORM out of the box: a full-stack framework such as Django may fit better.",
    "A one-off script that calls an API: you need an HTTP client (requests, httpx), not a server framework.",
  ],
  interview: [
    { q: "How does FastAPI decide whether a parameter is a path, query or body parameter?", a: "Names that appear in the path template are path parameters. Parameters of simple types (int, str, bool, ...) not in the path are query parameters. Parameters typed as pydantic models are read from the JSON body. `Query()`, `Path()`, `Header()`, `Body()` etc. make the source explicit and add constraints.", level: "Beginner" },
    { q: "What happens when a request fails validation?", a: "The endpoint is not called. FastAPI returns 422 with a `detail` array; each entry has `type`, `loc` (source and field, e.g. `[\"body\", \"quantity\"]`), `msg` and `input`. The handler can be customized with an exception handler for `RequestValidationError`.", level: "Beginner" },
    { q: "Where do the /docs pages come from?", a: "FastAPI builds an OpenAPI document from the registered routes, their parameters, status codes and the JSON Schemas of the pydantic models, serves it at `/openapi.json`, and renders it with Swagger UI at `/docs` and ReDoc at `/redoc`.", level: "Intermediate" },
    { q: "What is Depends used for?", a: "Dependency injection: FastAPI calls the dependency for each request and passes the result to the endpoint. It is used for database sessions (with `yield` for clean-up), authentication (`get_current_user`), pagination parameters and settings. Tests replace dependencies via `app.dependency_overrides`.", level: "Intermediate" },
    { q: "When should an endpoint be async def?", a: "When it awaits non-blocking libraries (async database drivers, httpx.AsyncClient). With blocking libraries use plain `def`, which FastAPI runs in a thread pool; blocking inside `async def` stalls the event loop.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "klib:api-http-fundamentals", label: "Concept note: HTTP fundamentals", href: "/knowledge-library/apis/api-http-fundamentals" },
    { entryId: "klib:api-status-codes", label: "Concept note: HTTP status codes (200, 201, 404, 422...)", href: "/knowledge-library/apis/api-status-codes" },
    { entryId: "note:python-api-integration", label: "Theory note: Python API integration (the client side)", href: "/notes/python-api-integration" },
    { entryId: "day:e101", label: "Daily e101: understand REST APIs", href: "/daily/engineer/day/101" },
  ],
  practice: [
    { kind: "python-exercise", ref: "validate-schema-dict", href: "/practice/python/validate-schema-dict", label: "Python: validate records against a schema spec" },
    { kind: "python-exercise", ref: "cast-record-schema", href: "/practice/python/cast-record-schema", label: "Python: cast records to a schema" },
    { kind: "daily", ref: "e102", href: "/daily/engineer/day/102", label: "Daily e102: HTTP methods and status codes" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "Visual tool: API request explorer" },
  ],
  revision: [
    "`@app.get(\"/items/{item_id}\")` + type hints = route, parsing, validation and docs.",
    "In the path = path param; simple type not in path = query param; pydantic model = JSON body.",
    "Invalid input never reaches your function: 422 with `detail[{type, loc, msg, input}]`.",
    "`HTTPException(status_code=404, detail=...)` for expected errors.",
    "`/openapi.json`, `/docs`, `/redoc` are generated from routes and models.",
    "`Depends` injects per-request resources; override them in tests.",
    "Blocking library: `def`; awaiting async library: `async def`.",
  ],
  keyTerms: [
    { term: "ASGI", md: "Asynchronous Server Gateway Interface: the standard between Python async web servers (uvicorn) and frameworks (FastAPI, Starlette)." },
    { term: "pydantic", md: "The data-validation library FastAPI uses to parse, convert and validate inputs and to produce JSON Schemas." },
    { term: "OpenAPI", md: "A standard, machine-readable description of an HTTP API (paths, operations, parameters, schemas)." },
  ],
  references: [
    "FastAPI documentation: Tutorial - User Guide (Path Parameters, Query Parameters, Request Body, Dependencies)",
    "FastAPI documentation: Handling Errors",
    "Pydantic documentation: Models, Validation errors, JSON Schema",
    "OpenAPI Specification 3.1",
    "RFC 9110 (HTTP Semantics): 422 Unprocessable Content",
  ],
});
