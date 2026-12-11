import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: describing HTTP APIs with OpenAPI 3.1. */
export default defineConceptNote({
  version: 1,
  id: "api-openapi",
  subject: "apis",
  category: "API design",
  title: "OpenAPI and Swagger: describing an HTTP API",
  difficulty: "Intermediate",
  summary: "An OpenAPI document is a machine-readable description of an HTTP API (paths, operations, parameters, bodies, responses, schemas, security) from which docs, client code, mocks and tests can be generated; Swagger is the older name of the 2.0 specification and a family of tools.",
  keywords: ["openapi", "swagger", "openapi 3.1", "api specification", "json schema", "components", "schemas", "operationid", "securityschemes", "design-first", "code-first", "api contract"],
  tags: ["openapi", "swagger", "api-design", "json-schema", "contracts"],
  estMinutes: 17,
  topics: ["api-openapi-and-swagger", "api-json"],
  prerequisites: ["klib:api-request-bodies", "klib:api-rest-architecture"],
  related: ["klib:api-versioning", "klib:api-status-codes", "klib:api-authentication", "klib:api-url-path-query-params", "note:etl-data-validation"],
  status: "published",
  covers: { tags: ["openapi", "schema", "contracts", "validation"], notes: ["python-api-integration", "etl-data-validation"] },

  learn: [
    "The structure of an OpenAPI 3.1 document: `openapi`, `info`, `servers`, `paths`, operations, `components` and `security`.",
    "How parameters, request bodies and responses are described, and how `$ref` reuses schemas from `components/schemas`.",
    "How OpenAPI 3.1 relates to JSON Schema 2020-12, and how \"Swagger\" relates to \"OpenAPI\".",
    "Design-first vs code-first, and what teams generate from the document (docs, clients, mocks, contract tests).",
  ],
  definition:
    "The **OpenAPI Specification** (OAS), maintained by the OpenAPI Initiative, is a standard, language-independent format for describing HTTP APIs in JSON or YAML. An OpenAPI document lists the API's **paths**, the **operations** (HTTP methods) on each, their **parameters**, **request bodies**, **responses** and **security** requirements, with data shapes written as **schemas**. Version 3.1 aligns its Schema Object with **JSON Schema draft 2020-12**. **Swagger** was the specification's name up to version 2.0 (2014); it was donated and renamed OpenAPI in 2016, and \"Swagger\" now usually means the tool family (Swagger UI, Swagger Editor).",
  why:
    "An API described only in prose drifts from the implementation and must be re-read by every consumer. A machine-readable contract can be reviewed before code exists, rendered as interactive documentation, used to generate client libraries and server stubs, served by mock servers and checked in tests so the implementation cannot quietly diverge. For data engineers it answers the practical questions at once: which endpoints, which parameters, which fields and types to expect, which status codes, and how to authenticate.",
  analogy:
    "An OpenAPI document is the architect's blueprint for an API: builders (server developers), electricians (client generators) and inspectors (contract tests) all work from the same drawing, and anyone can read the floor plan without walking through the building.",
  howItWorks: [
    {
      heading: "The top-level fields",
      blocks: [
        { type: "table", columns: ["Field", "Holds", "Required in 3.1"], rows: [
          ["`openapi`", "Spec version the document uses, e.g. `3.1.0`", "Yes"],
          ["`info`", "`title`, `version` (of *your* API), description, contact, license", "Yes"],
          ["`servers`", "Base URLs, e.g. `https://api.example.test/v1`", "No"],
          ["`paths`", "Path templates (`/orders/{orderId}`) and their operations", "One of paths, components, webhooks"],
          ["`components`", "Reusable `schemas`, `parameters`, `responses`, `securitySchemes`...", "No"],
          ["`security`", "Which security schemes apply by default", "No"],
          ["`webhooks`", "Requests the API sends to consumers (new in 3.1)", "No"],
        ], caption: "OpenAPI 3.1.0, OpenAPI Object. `info.version` is the API's own version, not the spec version." },
      ],
    },
    {
      heading: "Operations: parameters, request body, responses",
      blocks: [
        { type: "bullets", items: [
          "An **operation** is one method on one path (`get` on `/orders/{orderId}`), ideally with a unique `operationId` that generators turn into a function name.",
          "**Parameters** have a `name`, a location `in` (`path`, `query`, `header`, `cookie`) and a `schema`. Path parameters must be `required: true`.",
          "**requestBody** maps media types (`application/json`) to schemas.",
          "**responses** maps status codes (`200`, `404`, or `default`) to a description and, optionally, content schemas and headers.",
        ] },
        { type: "callout", tone: "definition", title: "$ref keeps it DRY", md: "`{\"$ref\": \"#/components/schemas/Order\"}` points to one shared definition. The fragment after `#` is a JSON Pointer (RFC 6901) into the same document; refs can also point to other files." },
      ],
    },
    {
      heading: "Schemas and security",
      blocks: [
        { type: "prose", md: "In 3.1 the Schema Object **is** JSON Schema 2020-12 (plus a few OpenAPI keywords such as `discriminator`): `type`, `properties`, `required`, `enum`, `format`, `items`, `oneOf`... One visible change from 3.0: nullable values are written `type: [string, \"null\"]` instead of `nullable: true`. Remember JSON Schema allows extra properties unless `additionalProperties: false` says otherwise." },
        { type: "prose", md: "`components/securitySchemes` names the authentication methods (`type: http` with `scheme: bearer`, `type: apiKey` in a header, `type: oauth2` with flows and scopes, `openIdConnect`, `mutualTLS`), and `security` applies them globally or per operation." },
      ],
    },
    {
      heading: "Design-first vs code-first",
      blocks: [
        { type: "comparison", columns: [{ title: "Design-first" }, { title: "Code-first" }], rows: [
          { label: "Source of truth", cells: ["The OpenAPI document, written and reviewed first", "Annotations/types in server code; the document is generated"] },
          { label: "Strength", cells: ["Consumers review and mock before code exists", "Document always matches the code that produced it"] },
          { label: "Risk", cells: ["Implementation drifts unless contract tests run", "API shape follows framework defaults; design review comes late"] },
        ], note: "Both are common; either way, run tests that compare real responses with the document." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "conceptmap",
        title: "How the parts of an OpenAPI document connect",
        desc: "The OpenAPI document has info, servers, paths and components. Each path has operations; each operation has parameters, a request body and responses. Request bodies and responses reference schemas in components, and security references security schemes.",
        provenance: "conceptual",
        nodes: [
          { id: "doc", label: "OpenAPI document", sub: "openapi: 3.1.0", shape: "doc", tone: "definition" },
          { id: "info", label: "info", sub: "title, version" },
          { id: "servers", label: "servers", sub: "base URLs" },
          { id: "paths", label: "paths", sub: "/orders/{orderId}" },
          { id: "op", label: "operation", sub: "get, operationId", tone: "definition" },
          { id: "params", label: "parameters", sub: "in: path / query / header" },
          { id: "body", label: "requestBody", sub: "application/json" },
          { id: "resp", label: "responses", sub: "200, 404, default", tone: "result" },
          { id: "schemas", label: "components/schemas", sub: "JSON Schema 2020-12", tone: "advanced" },
          { id: "sec", label: "securitySchemes", sub: "bearer, apiKey, oauth2", tone: "warning" },
        ],
        edges: [
          { from: "doc", to: "info", label: "describes", kind: "relates" },
          { from: "doc", to: "servers", label: "served at", kind: "relates" },
          { from: "doc", to: "paths", label: "contains", kind: "relates" },
          { from: "paths", to: "op", label: "one per method", kind: "relates" },
          { from: "op", to: "params", label: "takes", kind: "relates" },
          { from: "op", to: "body", label: "accepts", kind: "relates" },
          { from: "op", to: "resp", label: "returns", kind: "relates" },
          { from: "body", to: "schemas", label: "$ref", kind: "relates", style: "dashed" },
          { from: "resp", to: "schemas", label: "$ref", kind: "relates", style: "dashed" },
          { from: "op", to: "sec", label: "security", kind: "relates", style: "dashed" },
        ],
        steps: [
          { label: "The document and its metadata", show: ["doc", "info", "servers"] },
          { label: "Paths hold one operation per method", show: ["paths", "op"] },
          { label: "Each operation's inputs and outputs", show: ["params", "body", "resp"] },
          { label: "Shared schemas and security schemes via $ref", show: ["schemas", "sec"] },
        ],
      },
    },
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "What a team derives from one OpenAPI document",
        desc: "One reviewed OpenAPI document feeds interactive documentation, generated client libraries, server stubs, mock servers and contract tests.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "spec", label: "openapi.yaml", sub: "reviewed contract", shape: "doc", tone: "definition" },
          { id: "docs", label: "Interactive docs", sub: "e.g. Swagger UI" },
          { id: "clients", label: "Client libraries", sub: "generated" },
          { id: "stubs", label: "Server stubs", sub: "generated" },
          { id: "mock", label: "Mock server", sub: "test before backend exists" },
          { id: "tests", label: "Contract tests", sub: "real responses vs spec", tone: "result" },
        ],
        edges: [
          { from: "spec", to: "docs" },
          { from: "spec", to: "clients" },
          { from: "spec", to: "stubs" },
          { from: "spec", to: "mock" },
          { from: "spec", to: "tests" },
        ],
      },
    },
  ],
  syntax: {
    lang: "yaml",
    template: "openapi: {version}\ninfo: {info}\nservers: {servers}\npaths:\n  {path}:\n    {method}: {operation}\ncomponents:\n  schemas: {schemas}\n  securitySchemes: {security}",
    parts: [
      { key: "version", label: "openapi", md: "The specification version, `3.1.0`." },
      { key: "info", label: "info", md: "`title` and `version` of your API (required)." },
      { key: "servers", label: "servers", md: "Base URLs; paths are appended to them.", optional: true },
      { key: "path", label: "path template", md: "`/orders/{orderId}`; each `{name}` needs a matching path parameter." },
      { key: "method", label: "method", md: "Lower-case HTTP method: `get`, `post`, `put`, `patch`, `delete`..." },
      { key: "operation", label: "operation", md: "`operationId`, `parameters`, `requestBody`, `responses`, `security`.", tone: "definition" },
      { key: "schemas", label: "schemas", md: "Reusable JSON Schema 2020-12 definitions, referenced with `$ref`.", optional: true, tone: "advanced" },
      { key: "security", label: "securitySchemes", md: "Named authentication methods (http bearer, apiKey, oauth2...).", optional: true, tone: "warning" },
    ],
  },
  examples: [
    {
      title: "Read an OpenAPI 3.1 document: list operations and check a response (stdlib only)",
      lang: "python",
      code: String.raw`import json

SPEC = {
    "openapi": "3.1.0",
    "info": {"title": "Orders API", "version": "1.2.0"},
    "servers": [{"url": "https://api.example.test/v1"}],
    "paths": {
        "/orders": {
            "get": {"operationId": "listOrders",
                    "parameters": [{"name": "status", "in": "query", "schema": {"type": "string"}}],
                    "responses": {"200": {"description": "A page of orders"}}},
            "post": {"operationId": "createOrder",
                     "requestBody": {"required": True, "content": {"application/json": {"schema": {"$ref": "#/components/schemas/NewOrder"}}}},
                     "responses": {"201": {"description": "Created"}, "422": {"description": "Invalid order"}}},
        },
        "/orders/{orderId}": {
            "get": {"operationId": "getOrder",
                    "parameters": [{"name": "orderId", "in": "path", "required": True, "schema": {"type": "integer"}}],
                    "responses": {"200": {"description": "One order", "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Order"}}}},
                                  "404": {"description": "Not found"}}},
        },
    },
    "components": {"schemas": {
        "NewOrder": {"type": "object", "required": ["customer", "total"],
                     "properties": {"customer": {"type": "string"}, "total": {"type": "number"}}},
        "Order": {"type": "object", "required": ["id", "customer", "total", "status"],
                  "properties": {"id": {"type": "integer"}, "customer": {"type": "string"},
                                 "total": {"type": "number"}, "status": {"type": "string", "enum": ["open", "shipped"]}}},
    }},
}

for path, item in SPEC["paths"].items():
    for method, op in item.items():
        codes = ", ".join(op["responses"])
        print(f"{method.upper():5} {path:18} {op['operationId']:12} responses: {codes}")

def resolve(node):
    ref = node.get("$ref")
    if ref is None:
        return node
    target = SPEC
    for part in ref.removeprefix("#/").split("/"):
        target = target[part]
    return target

TYPES = {"integer": int, "number": (int, float), "string": str}

def check(instance, schema):
    errors = [f"missing required field: {f}" for f in schema["required"] if f not in instance]
    for name, rule in schema["properties"].items():
        if name in instance:
            value = instance[name]
            if not isinstance(value, TYPES[rule["type"]]) or isinstance(value, bool):
                errors.append(f"{name}: expected {rule['type']}")
            elif "enum" in rule and value not in rule["enum"]:
                errors.append(f"{name}: {value!r} not in {rule['enum']}")
    return errors

media = SPEC["paths"]["/orders/{orderId}"]["get"]["responses"]["200"]["content"]["application/json"]
schema = resolve(media["schema"])
good = json.loads('{"id": 42, "customer": "Asha", "total": 120.0, "status": "open", "channel": "web"}')
bad = json.loads('{"id": "42", "customer": "Asha", "status": "lost"}')
print("good:", check(good, schema) or "valid")
print("bad: ", check(bad, schema))`,
      run: "cpython",
      output: { kind: "text", text: "GET   /orders            listOrders   responses: 200\nPOST  /orders            createOrder  responses: 201, 422\nGET   /orders/{orderId}  getOrder     responses: 200, 404\ngood: valid\nbad:  ['missing required field: total', 'id: expected integer', \"status: 'lost' not in ['open', 'shipped']\"]" },
      walkthrough: [
        { lines: [3, 6], md: "The required top level: `openapi` (spec version), `info` (title and *API* version) and optional `servers`." },
        { lines: [7, 22], md: "`paths` holds two path templates with three operations. Each has an `operationId`, parameters with `in` and `schema`, an optional `requestBody` and `responses` keyed by status code." },
        { lines: [23, 30], md: "`components/schemas` defines `NewOrder` and `Order` once; operations point to them with `$ref`." },
        { lines: [32, 35], md: "Walk the document and list every operation with its response codes, as a documentation generator would." },
        { lines: [37, 44], md: "Resolve a local `$ref` by following its JSON Pointer path (`components` → `schemas` → `Order`)." },
        { lines: [46, 57], md: "A deliberately **minimal** check: required fields, a few `type`s and `enum`. It is not a JSON Schema validator (no `format`, nesting, `oneOf`...); real projects use a full validator library." },
        { lines: [59, 64], md: "The good response passes even with the extra `channel` field, because JSON Schema allows additional properties by default. The bad one has a string id, no total and an unknown status." },
      ],
    },
    {
      title: "The same API as an OpenAPI 3.1 YAML document (excerpt)",
      lang: "yaml",
      code: `openapi: 3.1.0
info:
  title: Orders API
  version: 1.2.0
servers:
  - url: https://api.example.test/v1
paths:
  /orders/{orderId}:
    get:
      operationId: getOrder
      parameters:
        - name: orderId
          in: path
          required: true
          schema: { type: integer }
      responses:
        "200":
          description: One order
          content:
            application/json:
              schema: { $ref: "#/components/schemas/Order" }
        "404":
          description: Not found
      security:
        - bearerAuth: []
components:
  schemas:
    Order:
      type: object
      required: [id, customer, total, status]
      properties:
        id: { type: integer }
        customer: { type: string }
        total: { type: number }
        status: { type: string, enum: [open, shipped] }
        note: { type: [string, "null"] }
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer`,
      run: "none",
      outputNote: "Illustrative document, not executed (YAML parsing needs a third-party library outside the verified stdlib harness). Tools such as Swagger UI or Redoc render it as interactive documentation.",
      walkthrough: [
        { lines: [1, 6], md: "Spec version, API title and version, base URL." },
        { lines: [7, 15], md: "One operation with a required integer path parameter matching `{orderId}`." },
        { lines: [16, 23], md: "Response codes are quoted strings in YAML; the 200 response references the shared `Order` schema." },
        { lines: [24, 25], md: "This operation requires the `bearerAuth` scheme (empty list = no OAuth scopes needed)." },
        { lines: [36, 36], md: "3.1 style nullable: a type array including `\"null\"` (3.0 used `nullable: true`)." },
        { lines: [37, 40], md: "`type: http, scheme: bearer` describes `Authorization: Bearer <token>` (RFC 6750)." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Confusing the spec version with the API version",
      wrong: { lang: "yaml", code: "openapi: 1.2.0\ninfo:\n  title: Orders API\n  version: 3.1.0" },
      right: { lang: "yaml", code: "openapi: 3.1.0\ninfo:\n  title: Orders API\n  version: 1.2.0" },
      why: "`openapi` is the version of the OpenAPI Specification the document follows; `info.version` is your API's own version. Tools refuse or misread a document with them swapped.",
    },
    {
      title: "Writing a 3.0 nullable in a 3.1 document",
      wrong: { lang: "yaml", code: "note:\n  type: string\n  nullable: true" },
      right: { lang: "yaml", code: "note:\n  type: [string, \"null\"]" },
      why: "OpenAPI 3.1 uses JSON Schema 2020-12, which has no `nullable` keyword; nullability is expressed with a type array.",
    },
    {
      title: "Letting the document drift from the implementation",
      wrong: { md: "The YAML says `total` is a number, the server returns `\"120.00\"`, and nobody notices until a generated client crashes." },
      right: { md: "Validate real responses against the document in CI (contract tests), or generate the document from the code." },
      why: "A stale contract is worse than none: consumers trust it and build on wrong assumptions.",
    },
  ],
  whenToUse: [
    "Any API with more than one consumer: publish its OpenAPI document as the contract.",
    "Design reviews: agree on paths, shapes and status codes before writing server code.",
    "Integrating a third-party API: read its OpenAPI document to see parameters, schemas and auth, or generate a client from it.",
  ],
  whenNotToUse: [
    "OpenAPI describes request/response HTTP APIs. Event streams and message brokers are usually described with AsyncAPI; GraphQL and gRPC have their own schema languages.",
    "Do not treat a generated client as a substitute for timeouts, retries and error handling; generators describe the contract, not resilience.",
  ],
  interview: [
    { q: "What is the difference between OpenAPI and Swagger?", a: "OpenAPI is the specification (current 3.1), maintained by the OpenAPI Initiative. Swagger was the specification's name up to 2.0; after it was donated in 2016 the spec was renamed OpenAPI, and Swagger now refers mainly to a set of tools (Swagger UI, Editor, Codegen) that work with OpenAPI documents.", level: "Beginner" },
    { q: "What are the main parts of an OpenAPI document?", a: "`openapi` (spec version), `info` (title, API version), `servers`, `paths` with operations (parameters, requestBody, responses, security), `components` for reusable schemas, parameters, responses and securitySchemes, and in 3.1 optionally `webhooks`.", level: "Beginner" },
    { q: "What changed in OpenAPI 3.1 compared with 3.0?", a: "The Schema Object is fully aligned with JSON Schema 2020-12 (for example nullability via `type: [x, \"null\"]` instead of `nullable`), a top-level `webhooks` section was added, and `paths` became optional so a document can describe only components or webhooks.", level: "Intermediate" },
    { q: "Design-first or code-first?", a: "Design-first writes and reviews the document before code, so consumers can mock and give feedback early, but needs contract tests to keep the implementation aligned. Code-first generates the document from annotated code, so it matches the implementation, but design review tends to happen late. Many teams combine them with CI checks.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e134", label: "Daily lesson (engineer day 134): Schema checks and data contracts", href: "/daily/engineer/day/134" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
    { entryId: "note:etl-data-validation", label: "Theory note: Data validation in ETL", href: "/notes/etl-data-validation" },
  ],
  practice: [
    { kind: "python-exercise", ref: "validate-schema-dict", href: "/practice/python/validate-schema-dict", label: "Validate Records Against A Schema Spec" },
    { kind: "python-exercise", ref: "config-driven-record-validator", href: "/practice/python/config-driven-record-validator", label: "Config Driven Record Validator" },
    { kind: "daily", ref: "e134", href: "/daily/engineer/day/134", label: "Day 134: Schema checks and data contracts" },
    { kind: "project", ref: "rest-api-to-postgres", href: "/projects-lab/rest-api-to-postgres", label: "Project: REST API to PostgreSQL" },
  ],
  revision: [
    "OpenAPI = machine-readable HTTP API contract (JSON or YAML). Swagger = 2.0-era name + tools.",
    "Top level: openapi, info (title, version), servers, paths, components, security, webhooks (3.1).",
    "Operation = method on a path: operationId, parameters (in: path/query/header/cookie), requestBody, responses.",
    "Schemas live in components/schemas and are reused with $ref; 3.1 schemas are JSON Schema 2020-12.",
    "Generate docs, clients, mocks; keep it honest with contract tests.",
  ],
  keyTerms: [
    { term: "Operation", md: "One HTTP method on one path in an OpenAPI document." },
    { term: "$ref", md: "A reference (JSON Pointer) to a reusable definition, usually under `components`." },
    { term: "Contract test", md: "A test that checks real requests/responses against the API description." },
  ],
  references: [
    "OpenAPI Specification 3.1.0 (OpenAPI Initiative)",
    "Swagger / OpenAPI Specification 2.0",
    "JSON Schema draft 2020-12 (Core and Validation)",
    "RFC 6901 (JSON Pointer)",
    "RFC 8259 (JSON)",
    "RFC 6750 (Bearer Token Usage)",
    "YAML 1.2 specification",
  ],
});
