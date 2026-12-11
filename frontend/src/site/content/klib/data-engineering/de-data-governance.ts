import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): gap note. Governance was only mentioned in cloud-* notes (cloud-security, cloud-iam, cloud-data-lakes). */
export default defineConceptNote({
  version: 1,
  id: "de-data-governance",
  subject: "data-engineering",
  category: "Data operations",
  title: "Data governance: catalog, ownership, access, PII and retention",
  difficulty: "Intermediate",
  summary: "Data governance is the set of roles, policies and controls that decide who owns each dataset, what it means, who may access it, how sensitive data is protected and how long data is kept, enforced in the platform rather than in documents.",
  keywords: ["data governance", "data catalog", "data ownership", "data steward", "access control", "pii", "masking", "retention", "classification", "least privilege", "gdpr", "row level security"],
  tags: ["governance", "security", "privacy", "metadata"],
  estMinutes: 16,
  topics: ["de-data-governance"],
  prerequisites: ["klib:de-fundamentals", "klib:de-data-lineage"],
  related: ["klib:de-data-observability", "klib:de-data-lineage", "note:cloud-security", "note:cloud-iam", "note:cloud-data-lakes", "note:dbt-documentation"],
  status: "published",
  covers: {
    tags: ["governance", "pii", "masking", "access control", "retention"],
    learningTopics: ["cloud-security", "cloud-iam"],
    notes: ["cloud-security", "cloud-iam", "cloud-data-lakes"],
  },

  learn: [
    "The building blocks of governance: catalog, ownership and stewardship, classification, access, retention.",
    "How to protect PII with classification, least-privilege access, masking and row-level security.",
    "How retention and deletion policies are applied as code.",
    "How governance connects to lineage, quality and compliance obligations such as GDPR.",
  ],
  definition:
    "**Data governance** is the organisational framework of **roles** (owners, stewards, custodians), **policies** (classification, access, quality, retention) and **controls** (catalog entries, grants, masking, audit logs, automated deletion) that make sure data is known, trustworthy, secure and used in line with law and company rules.",
  why:
    "As a platform grows, nobody knows what half the tables mean, who to ask about them, or whether they contain personal data. Analysts pick the wrong `revenue` column, an intern can query card numbers, and a deletion request cannot be honoured because copies are everywhere. Governance answers *what is this, who owns it, who may see it and how long do we keep it* for every dataset, and makes the platform enforce the answers.",
  analogy:
    "A library: the catalog says what each book is and where it is, a librarian is responsible for each section, some rooms need a reader's pass, rare books are shown only as copies, and old newspapers are discarded on a schedule.",
  howItWorks: [
    {
      heading: "Building blocks",
      blocks: [
        { type: "glossary", items: [
          { term: "Data catalog", md: "Searchable inventory of datasets with descriptions, schemas, owners, classifications, lineage and usage." },
          { term: "Owner", md: "Accountable person or team for a dataset: decides access, answers questions, fixes incidents." },
          { term: "Steward", md: "Maintains definitions and quality rules for a business domain (what counts as an *active customer*)." },
          { term: "Classification", md: "Sensitivity label per dataset or column: public, internal, confidential, PII, special-category data." },
          { term: "Retention policy", md: "How long each kind of data is kept and the legal or business basis for keeping it." },
        ] },
      ],
    },
    {
      heading: "Protecting sensitive data",
      blocks: [
        { type: "bullets", style: "number", items: [
          "**Classify** columns at ingestion (manually, by rules or by scanning) and record the label in the catalog.",
          "**Least privilege**: grant roles, not people, the minimum access; analysts get curated views, not raw tables.",
          "**Masking and pseudonymisation**: expose `***@example.com` or a hashed key instead of the value when the full value is not needed.",
          "**Row-level security**: restrict which rows a role sees (PostgreSQL `CREATE POLICY` with `ENABLE ROW LEVEL SECURITY`).",
          "**Audit**: log who accessed sensitive data, and review grants regularly.",
        ] },
        { type: "callout", tone: "warning", title: "Pseudonymised is still personal data", md: "Under GDPR, data that can be re-identified with additional information (a hashed email plus the hash key) is still personal data. Only truly anonymised data falls outside its scope." },
      ],
    },
    {
      heading: "Retention and deletion",
      blocks: [
        { type: "prose", md: "Keeping data forever increases cost and risk. Privacy principles such as **storage limitation** and **data minimisation** (GDPR Article 5) require keeping personal data only as long as needed for its purpose. Retention is implemented as scheduled, logged deletion per table, driven by a policy table, plus a process that follows lineage to every copy when a person asks for erasure." },
      ],
    },
    {
      heading: "Governance as code",
      blocks: [
        { type: "prose", md: "Policies stay effective when they live next to the data: owners and descriptions in model YAML, classifications as tags or column comments, grants and masking views in version-controlled SQL, retention jobs in the orchestrator, and checks that fail a deployment when a new PII column has no owner." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "Governance controls around a customer table",
        desc: "The customers table sits in the warehouse. The data catalog records its owner, description, column classifications and lineage. The analyst role cannot read the raw table but can read a masked view. A retention job deletes rows older than the policy allows. An audit log records access. Policies are defined as code and applied by the platform.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "wh", label: "Warehouse", tone: "definition" },
          { id: "ctl", label: "Controls", tone: "advanced", style: "dashed" },
        ],
        nodes: [
          { id: "policy", label: "policies as code", sub: "owners, tags, grants, retention", shape: "doc" },
          { id: "catalog", label: "data catalog", sub: "owner, meaning, PII tags, lineage", shape: "db", group: "ctl" },
          { id: "raw", label: "customers (raw)", sub: "full_name, email = PII", shape: "db", group: "wh", tone: "warning" },
          { id: "view", label: "customers_masked", sub: "masked PII", shape: "db", group: "wh", tone: "result" },
          { id: "analyst", label: "analyst role", shape: "actor" },
          { id: "ret", label: "retention job", sub: "delete past policy", shape: "service", group: "ctl" },
          { id: "audit", label: "audit log", sub: "who read what", shape: "doc", group: "ctl" },
        ],
        edges: [
          { from: "policy", to: "catalog", label: "publish" },
          { from: "catalog", to: "raw", label: "classifies", kind: "relates", style: "dotted" },
          { from: "raw", to: "view", label: "mask" },
          { from: "analyst", to: "view", label: "GRANT SELECT", tone: "result" },
          { from: "analyst", to: "raw", label: "no access", style: "dashed", tone: "warning" },
          { from: "ret", to: "raw", label: "DELETE old rows" },
          { from: "view", to: "audit", kind: "async", style: "dotted" },
        ],
        steps: [
          { label: "Policies are defined as code and published to the catalog", show: ["policy", "catalog"] },
          { label: "The catalog classifies PII columns in the raw table", show: ["raw"] },
          { label: "Analysts read a masked view, never the raw table", show: ["view", "analyst"] },
          { label: "Retention and audit run continuously", show: ["ret", "audit"] },
        ],
      },
    },
  ],
  examples: [
    {
      title: "Least privilege: a masked view for the analyst role",
      lang: "sql",
      setup: `CREATE TABLE customers (customer_id int PRIMARY KEY, full_name text NOT NULL, email text NOT NULL, country text NOT NULL);
INSERT INTO customers VALUES
  (1, 'Asha Rao',   'asha.rao@example.com', 'IN'),
  (2, 'Ben Okafor', 'ben@example.org',      'UK'),
  (3, 'Chen Wei',   'chen.w@example.net',   'SG');
CREATE TABLE data_catalog (table_name text, column_name text, classification text, owner text);
INSERT INTO data_catalog VALUES
  ('customers', 'customer_id', 'internal', 'crm-team'),
  ('customers', 'full_name',   'pii',      'crm-team'),
  ('customers', 'email',       'pii',      'crm-team'),
  ('customers', 'country',     'internal', 'crm-team');
CREATE ROLE analyst NOLOGIN;`,
      code: `CREATE VIEW customers_masked AS
SELECT customer_id,
       left(full_name, 1) || '***'                   AS full_name,
       regexp_replace(email, '^[^@]+', '***')        AS email,
       country
FROM customers;

REVOKE ALL ON customers FROM analyst;
GRANT SELECT ON customers_masked TO analyst;

SELECT m.customer_id, m.full_name, m.email, m.country,
       has_table_privilege('analyst', 'customers', 'SELECT')        AS analyst_reads_raw,
       has_table_privilege('analyst', 'customers_masked', 'SELECT') AS analyst_reads_masked
FROM customers_masked AS m
ORDER BY m.customer_id;`,
      run: "pglite",
      output: {
        kind: "table",
        columns: ["customer_id", "full_name", "email", "country", "analyst_reads_raw", "analyst_reads_masked"],
        rows: [
          [1, "A***", "***@example.com", "IN", false, true],
          [2, "B***", "***@example.org", "UK", false, true],
          [3, "C***", "***@example.net", "SG", false, true],
        ],
      },
      walkthrough: [
        { lines: [1, 6], md: "The catalog marks `full_name` and `email` as PII, so the view masks them: first initial only, and the local part of the email replaced. `country` stays readable for analysis." },
        { lines: [8, 9], md: "Least privilege: the `analyst` role has no rights on the raw table and `SELECT` on the masked view only." },
        { lines: [11, 15], md: "`has_table_privilege` confirms the grants: false for the raw table, true for the view. Analysts can still count customers per country without seeing who they are." },
      ],
    },
    {
      title: "Retention policy applied as code",
      lang: "sql",
      setup: `CREATE TABLE retention_policy (table_name text PRIMARY KEY, keep_days int NOT NULL, legal_basis text NOT NULL);
INSERT INTO retention_policy VALUES ('web_events', 90, 'analytics, consented'), ('support_tickets', 730, 'contract');
CREATE TABLE web_events (event_id int PRIMARY KEY, customer_id int, event_date date NOT NULL);
INSERT INTO web_events VALUES (1, 1, '2025-10-01'), (2, 2, '2025-11-20'), (3, 1, '2025-12-15'), (4, 3, '2026-02-27');`,
      code: `WITH policy AS (
  SELECT date '2026-03-01' - keep_days AS cutoff
  FROM retention_policy
  WHERE table_name = 'web_events'
),
purged AS (
  DELETE FROM web_events
  WHERE event_date < (SELECT cutoff FROM policy)
  RETURNING event_id, event_date
)
SELECT event_id, event_date, 'deleted' AS action FROM purged
UNION ALL
SELECT event_id, event_date, 'kept'
FROM web_events
WHERE event_date >= (SELECT cutoff FROM policy)
ORDER BY event_id;`,
      run: "pglite",
      output: {
        kind: "table",
        columns: ["event_id", "event_date", "action"],
        rows: [
          [1, "2025-10-01", "deleted"],
          [2, "2025-11-20", "deleted"],
          [3, "2025-12-15", "kept"],
          [4, "2026-02-27", "kept"],
        ],
      },
      walkthrough: [
        { lines: [1, 5], md: "The cutoff comes from the policy table, not from a number hard-coded in the job: 2026-03-01 minus 90 days is 2025-12-01. A fixed run date keeps the example reproducible; a real job uses `current_date`." },
        { lines: [6, 10], md: "A data-modifying CTE deletes the expired rows and returns them, so the job can log exactly what it removed." },
        { lines: [11, 16], md: "The report lists deleted and kept rows. The `kept` branch filters explicitly because all parts of one statement see the table as it was before the delete." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Governance as a document nobody enforces",
      wrong: { md: "A policy PDF saying PII must be masked, while raw tables are readable by every analyst." },
      right: { md: "Encode the policy: grants, masking views, row-level security and CI checks that block unowned or unclassified PII columns." },
      why: "Only controls the platform enforces protect data; documents describe intentions.",
    },
    {
      title: "Granting access to individuals",
      wrong: { lang: "sql", code: "GRANT SELECT ON customers TO alice, bob, carol;" },
      right: { lang: "sql", code: "GRANT SELECT ON customers_masked TO analyst;\nGRANT analyst TO alice, bob, carol;" },
      why: "Role-based grants are reviewable and revoked in one place when people change teams; per-person grants accumulate.",
    },
    {
      title: "Deleting from one table only",
      wrong: { md: "Honouring an erasure request by deleting the customer from `customers` alone." },
      right: { md: "Follow column lineage to every copy (staging, marts, exports, backups policy) and delete or anonymise there too." },
      why: "Personal data copied downstream is still personal data; lineage tells you where the copies are.",
    },
  ],
  whenToUse: [
    "Any platform holding personal, financial or health data.",
    "When several teams share a warehouse and need to know what tables mean and whom to ask.",
    "Before exposing data outside the team (BI self-service, reverse ETL, data sharing).",
    "When regulations or contracts set retention or access requirements.",
  ],
  whenNotToUse: [
    "Do not impose heavy approval workflows on non-sensitive sandbox data: proportionate controls keep people from working around them.",
  ],
  interview: [
    { q: "What is data governance?", a: "The roles, policies and controls that ensure data is known (catalogued, defined), owned, trustworthy, secure and used lawfully: ownership, classification, access, quality, retention and audit.", level: "Beginner" },
    { q: "How would you protect PII in a warehouse?", a: "Classify PII columns, restrict raw tables to a small role, give analysts masked or pseudonymised views, use row-level security where needed, audit access, and minimise and expire data under a retention policy.", level: "Intermediate" },
    { q: "What is the difference between an owner and a steward?", a: "The owner is accountable for a dataset (access decisions, incidents); the steward maintains definitions and quality rules for a business domain. In small teams one person may do both.", level: "Intermediate" },
    { q: "How do you implement a retention policy?", a: "Store retention per table in a policy table or config, run a scheduled, logged deletion (or partition drop) based on it, and include downstream copies found through lineage.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:cloud-security", label: "Theory note: cloud security", href: "/notes/cloud-security" },
    { entryId: "note:cloud-iam", label: "Theory note: identity and access management", href: "/notes/cloud-iam" },
    { entryId: "note:cloud-data-lakes", label: "Theory note: data lakes (governance in the lake)", href: "/notes/cloud-data-lakes" },
    { entryId: "note:dbt-documentation", label: "Theory note: dbt documentation (owners and descriptions)", href: "/notes/dbt-documentation" },
    { entryId: "note:views", label: "Theory note: views", href: "/notes/views" },
  ],
  practice: [
    { kind: "python-exercise", ref: "mask-customer-emails", href: "/practice/python/mask-customer-emails", label: "Mask customer emails" },
    { kind: "python-exercise", ref: "validate-schema-dict", href: "/practice/python/validate-schema-dict", label: "Validate records against a schema spec" },
    { kind: "python-exercise", ref: "config-driven-record-validator", href: "/practice/python/config-driven-record-validator", label: "Config-driven record validator" },
    { kind: "daily", ref: "e122", href: "/daily/engineer/day/122", label: "Day 122: Configuration and secrets" },
  ],
  revision: [
    "Governance = roles + policies + enforced controls.",
    "Catalog: what it is, who owns it, how sensitive, where it flows.",
    "PII: classify → least-privilege roles → masked views / RLS → audit.",
    "Retention as code: policy table + scheduled, logged deletion, following lineage.",
    "Pseudonymised data is still personal data under GDPR.",
  ],
  keyTerms: [
    { term: "Least privilege", md: "Granting only the access a role needs for its task." },
    { term: "Row-level security", md: "Policies that filter which rows a role may see or modify." },
    { term: "Pseudonymisation", md: "Replacing identifiers with tokens that can be re-linked with extra information." },
  ],
  references: [
    "DAMA International, DAMA-DMBOK: Data Management Body of Knowledge (2nd edition)",
    "Regulation (EU) 2016/679 (GDPR), Article 5 (principles: data minimisation, storage limitation) and Article 4(5) (pseudonymisation)",
    "PostgreSQL 18 documentation: Privileges, GRANT, Row Security Policies",
  ],
});
