import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/cloud/cloud-security.md (/notes/cloud-security). Converter TD2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cloud-security",
  sourceHash: "51aa94b97420",
  title: "Cloud security: layers around the data",
  summary: "Security for cloud data platforms: the shared responsibility model, key management and envelope encryption, TLS enforcement, blocking public access, secrets fetched at runtime, column masking and row-level security, audit logs kept apart, and a PII-handling checklist on AWS, Azure and Google Cloud.",
  author: "TD2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD2", notes: ["Content: passed. Added facts checked: PostgreSQL superusers always bypass RLS, and table owners bypass it unless FORCE ROW LEVEL SECURITY is set (correct); unsalted hashes of guessable values can be brute-forced (correct). Envelope-encryption edges are right: data and data key point to encrypted data; data key and master key point to encrypted data key. Pandas masking output was verified by the gate and is labelled as a model. Code is verbatim, and the annotation lines are right.", "Visual: passed. No PDF or DOM findings.", "Checks: printed .md read side by side in full; code verbatim; every annotation and walkthrough line counted; every diagram edge checked against the source flow; gate handwrittenNotes -t note:cloud-security passed; static check 0 broken/longLines/crowded; PDF check 0 missing headings/code lines, no blank pages; lead DOM JSON 390/1280 light/dark bad [] (no overflow, clipping, contrast, heading or console issues)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: security is layers",
      kicker: "1",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        { type: "prose", md: "Data platforms **concentrate the most sensitive data in one place**. Security is a set of **layers**: identity, network, encryption, secrets, data-level controls and audit." },
        { type: "callout", tone: "warning", title: "How breaches really happen", md: "Most cloud data breaches come from **misconfiguration**: **public buckets, leaked keys, over-broad permissions**. All three are on the **customer side** of the shared responsibility line." },
      ],
    },
    {
      id: "definition",
      heading: "Definition: who secures what",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        {
          type: "compare",
          left: { title: "The provider secures", tone: "graphite", blocks: [{ type: "bullets", items: ["Physical **data centres**", "**Hardware**", "**Managed service internals**"] }] },
          right: { title: "You secure", tone: "definition", blocks: [{ type: "bullets", items: ["**Identities** and **permissions**", "**Network exposure**", "**Data classification**", "**Encryption key choices**", "**Application code**"] }] },
          verdict: "The **shared responsibility model**.",
        },
        {
          type: "comparison",
          title: "Security services per cloud",
          rowHeader: "Control",
          columns: [{ title: "AWS" }, { title: "Azure" }, { title: "Google Cloud" }],
          rows: [
            { label: "Key management", cells: ["KMS", "Key Vault (keys), Managed HSM", "Cloud KMS"] },
            { label: "Secrets", cells: ["Secrets Manager, SSM Parameter Store", "Key Vault (secrets)", "Secret Manager"] },
            { label: "API audit", cells: ["CloudTrail", "Activity log, resource logs", "Cloud Audit Logs"] },
            { label: "Threat detection / posture", cells: ["GuardDuty, Security Hub", "Microsoft Defender for Cloud", "Security Command Center"] },
            { label: "Sensitive data discovery", cells: ["Macie", "Purview", "Sensitive Data Protection"] },
            { label: "Org guardrails", cells: ["Service control policies", "Azure Policy", "Organization policies"] },
          ],
          note: "The printed note's definition table, as a grid.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: encryption, secrets, data-level controls",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Encryption at rest", md: "**On by default** for S3, Azure Storage and GCS. **Customer-managed keys** (CMK/CMEK) let you control **rotation, access and revocation** of the key." },
            { term: "Encryption in transit", md: "**TLS** for all endpoints; **enforce it with policies**." },
            { term: "Secrets", md: "Live in a **secret store**, fetched **at runtime by an identity**, never committed to Git.", tone: "definition" },
            { term: "Data-level controls", md: "**Column masking, row-level security, tag-based policies** in Lake Formation, Unity Catalog, Synapse/Fabric or BigQuery policy tags." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Envelope encryption",
            desc: "The data is encrypted with a data key. The data key itself is encrypted with a master key that stays in KMS, and the encrypted data key is stored with the data. To read, only the small data key is sent to KMS for decryption. Revoking the master key means the data key can no longer be decrypted, so the data becomes unreadable.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "data", label: "data", shape: "doc" },
              { id: "dk", label: "data key" },
              { id: "enc", label: "encrypted data", shape: "db", tone: "result" },
              { id: "mk", label: "master key", sub: "held in KMS", tone: "definition" },
              { id: "edk", label: "encrypted data key", sub: "stored with the data" },
            ],
            edges: [
              { from: "data", to: "enc", label: "encrypt" },
              { from: "dk", to: "enc", label: "key used" },
              { from: "dk", to: "edk", label: "encrypt" },
              { from: "mk", to: "edk", label: "key used" },
            ],
            caption: "**Revoke the master key** and every data key it protects becomes undecryptable: the data is unreadable.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: enforce TLS, block public access, default KMS",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "{\n  \"Version\": \"2012-10-17\",\n  \"Statement\": [{\n    \"Sid\": \"DenyInsecureTransport\",\n    \"Effect\": \"Deny\",\n    \"Principal\": \"*\",\n    \"Action\": \"s3:*\",\n    \"Resource\": [\"arn:aws:s3:::acme-lake\", \"arn:aws:s3:::acme-lake/*\"],\n    \"Condition\": {\"Bool\": {\"aws:SecureTransport\": \"false\"}}\n  }]\n}",
          caption: "S3 bucket policy that denies non-TLS access, as printed.",
          annotations: [
            { line: 5, note: "An explicit **Deny**: no Allow can override it.", tone: "warning" },
            { line: 6, note: "For **everyone**..." },
            { line: 8, note: "...on the bucket **and** every object in it..." },
            { line: 9, note: "...whenever the request is **not over TLS**.", tone: "definition" },
          ],
        },
        {
          type: "code", lang: "text",
          code: "aws s3api put-public-access-block --bucket acme-lake \\\n  --public-access-block-configuration \\\n  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true\naws s3api put-bucket-encryption --bucket acme-lake --server-side-encryption-configuration \\\n  '{\"Rules\":[{\"ApplyServerSideEncryptionByDefault\":{\"SSEAlgorithm\":\"aws:kms\",\"KMSMasterKeyID\":\"alias/lake\"}}]}'",
          caption: "Block public access and set default KMS encryption, as printed. Not run here (needs AWS).",
          annotations: [
            { line: 3, note: "All four switches on: **no public ACLs or policies** take effect.", tone: "result" },
            { line: 5, note: "New objects encrypted with the **KMS key** `alias/lake` by default." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: secrets at runtime, row-level security",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "# AWS\nimport boto3\npw = boto3.client(\"secretsmanager\").get_secret_value(SecretId=\"prod/orders-db\")[\"SecretString\"]\n\n# Azure\nfrom azure.identity import DefaultAzureCredential\nfrom azure.keyvault.secrets import SecretClient\npw = SecretClient(\"https://kv-acme.vault.azure.net\", DefaultAzureCredential()).get_secret(\"orders-db\").value\n\n# Google Cloud\nfrom google.cloud import secretmanager\nc = secretmanager.SecretManagerServiceClient()\npw = c.access_secret_version(name=\"projects/acme/secrets/orders-db/versions/latest\").payload.data.decode()",
          caption: "Read a database password at runtime on each cloud, as printed. Needs cloud accounts, so not run here.",
          annotations: [
            { line: 3, note: "AWS: **Secrets Manager**, authorised by the job's role." },
            { line: 8, note: "Azure: **Key Vault**, via the managed identity (`DefaultAzureCredential`).", tone: "definition" },
            { line: 13, note: "Google Cloud: **Secret Manager**, the `latest` version.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "sql",
          code: "ALTER TABLE orders ENABLE ROW LEVEL SECURITY;\nCREATE POLICY region_rep ON orders\n  USING (ship_country = current_setting('app.country'));",
          caption: "PostgreSQL row-level security, the same idea locally (syntax only, as printed).",
          annotations: [
            { line: 1, note: "From now on, policies decide **which rows** a role sees." },
            { line: 3, note: "Visible rows: those whose `ship_country` matches the **session setting** `app.country`.", tone: "definition" },
          ],
        },
        { type: "margin", tone: "warning", md: "PostgreSQL **superusers always bypass** row-level security, and **table owners** bypass it unless `FORCE ROW LEVEL SECURITY` is set: test policies as the real reader role." },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: defence in depth around a lake",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Every request passes every layer",
            desc: "An analyst or job authenticates through an identity provider with MFA, or as a workload identity. It gets least-privilege roles. Those reach storage only through private endpoints with no public access. Storage is encrypted with KMS keys, and column masking and row filters apply on top. Role activity also flows to audit logs kept in a separate account or project.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "user", label: "analyst or job", shape: "actor" },
              { id: "idp", label: "identity provider", sub: "MFA / workload identity" },
              { id: "iam", label: "least-privilege roles", tone: "definition" },
              { id: "net", label: "private endpoints", sub: "no public access" },
              { id: "data", label: "encrypted storage", sub: "KMS keys", shape: "db" },
              { id: "fine", label: "column masking", sub: "and row filters", tone: "result" },
              { id: "audit", label: "audit logs", sub: "separate account/project", tone: "warning" },
            ],
            edges: [
              { from: "user", to: "idp" },
              { from: "idp", to: "iam" },
              { from: "iam", to: "net" },
              { from: "net", to: "data" },
              { from: "data", to: "fine" },
              { from: "iam", to: "audit" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a customer table with emails and phones",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Tag", md: "Tag the columns as **PII** in the catalog (Lake Formation LF-tags, Purview classifications, BigQuery policy tags)." },
            { title: "Restrict", md: "Raw access **only for a small group**; others see **masked or hashed** values.", tone: "definition" },
            { title: "Encrypt", md: "Encrypt the bucket with a **customer-managed key** limited to pipeline roles." },
            { title: "Audit", md: "Send audit logs to a **separate security account/project** with retention locks." },
            { title: "Alert", md: "Alert on access from **unexpected principals**.", tone: "warning" },
          ],
        },
        {
          type: "example",
          example: {
            title: "What a region analyst sees: rows filtered, PII masked",
            lang: "python",
            code: "import hashlib\nimport pandas as pd\n\ncustomers = pd.DataFrame({\n    \"customer_id\": [1, 2, 3],\n    \"email\": [\"ana@example.com\", \"ben@example.com\", \"eva@example.com\"],\n    \"phone\": [\"+49 151 1234567\", \"+33 6 12345678\", \"+49 160 7654321\"],\n    \"country\": [\"Germany\", \"France\", \"Germany\"],\n})\n\ndef analyst_view(df, country):\n    out = df[df[\"country\"] == country].copy()                 # row filter\n    out[\"email\"] = out[\"email\"].map(lambda e: hashlib.sha256(e.encode()).hexdigest()[:10])\n    out[\"phone\"] = \"***\" + out[\"phone\"].str[-4:]             # column mask\n    return out\n\nprint(analyst_view(customers, \"Germany\").to_string(index=False))",
            run: "cpython",
            output: { kind: "text", text: " customer_id      email   phone country\n           1 8e43ca3770 ***4567 Germany\n           3 cfc3a741cd ***4321 Germany" },
            walkthrough: [
              { lines: [4, 9], md: "A made-up customer table with two PII columns." },
              { lines: [12, 12], md: "**Row filter**: only the analyst's country, like the row-level policy above." },
              { lines: [13, 13], md: "**Hash** the email: the same email always gives the same token, so joins and counts still work." },
              { lines: [14, 14], md: "**Mask** the phone: keep only the last four digits." },
            ],
            outputNote: "Models in pandas what catalog masking and row policies return to a restricted reader; executed with CPython. Real platforms apply these rules in the engine, and unsalted hashes of guessable values can be reversed by brute force.",
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "**Public buckets**, or SAS tokens and presigned URLs with **very long expiry**.",
            "**Secrets** in environment files, notebooks or **Git history**.",
            "**One admin role** used by every pipeline.",
            "Copying **production PII into dev** without masking.",
            "**Turning off audit logs** to save money.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "9",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Enforce **guardrails centrally** (SCPs, Azure Policy, organization policies).",
            "**Rotate** secrets and keys; prefer **identities that need no secrets**.",
            "**Classify data** and apply column/row controls in the catalog.",
            "**Private networking** for storage, warehouses and secret stores.",
            "**Scan IaC** for misconfigurations in CI.",
            "KMS calls add a small **latency and request cost**; **S3 Bucket Keys** reduce KMS request volume.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the shared responsibility model?",
        "What is envelope encryption?",
        "How would you protect PII in a warehouse?",
        "How do you keep secrets out of code?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Does default S3 encryption stop an over-permissioned role reading data?", md: "**No.** Default encryption protects disks; anyone **authorised to read** the object gets it decrypted. Access control is still IAM and bucket policy. A **CMK adds a second gate** through its key policy." },
            { title: "Where should a pipeline's database password live?", md: "In **Secrets Manager, Key Vault or Secret Manager**, fetched at runtime by the job's role, managed identity or service account." },
            { title: "Why send audit logs to a separate account or project?", md: "An attacker who compromises the data account **cannot delete or alter the evidence**." },
            { title: "What is the shared responsibility model?", md: "The provider secures the **cloud infrastructure**; you secure **what you put in it**: identities, permissions, configuration, data and code. Managed services shift more to the provider, but **data access stays with you**." },
            { title: "What is envelope encryption?", md: "Data encrypted with a **data key**, the data key encrypted by a **master key in KMS**. Only the small data key goes to KMS for decryption; revoking the master key cuts off **all data it protects**." },
            { title: "How would you protect PII in a warehouse?", md: "Classify and **tag** columns, **mask** or apply column-level security, **row-level policies** where needed, restrict raw access to few roles, **tokenise or hash** where raw values are not needed, and **audit** access." },
            { title: "How do you keep secrets out of code?", md: "A **managed secret store**, read access for the **workload identity**, fetch **at runtime**, and **scan repositories** for leaked secrets." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Shared responsibility: you own identity, config and data.",
    "Encryption at rest is default; CMKs add control.",
    "Secrets in Secrets Manager / Key Vault / Secret Manager.",
    "Block public access; enforce TLS.",
    "Column masking and row filters for PII.",
    "Audit logs (CloudTrail, Activity log, Audit Logs) kept separate.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn natively as the defence-in-depth diagram in section 6 with the same nodes and edges." }],
});
