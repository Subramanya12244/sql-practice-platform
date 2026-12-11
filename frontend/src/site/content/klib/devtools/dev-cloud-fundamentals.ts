import { defineConceptNote } from "../../../lib/klib/types";

/** C4 (devtools). Vendor-neutral entry point; the cloud-* theory notes cover AWS, GCP and Azure services in depth. No pricing. */
export default defineConceptNote({
  version: 1,
  id: "dev-cloud-fundamentals",
  subject: "devtools",
  category: "Cloud",
  title: "Cloud fundamentals: IaaS, PaaS, SaaS, regions and shared responsibility",
  difficulty: "Beginner",
  summary: "Cloud computing rents compute, storage and managed services on demand; the service model (IaaS, PaaS, SaaS) decides how much the provider runs for you, regions and zones decide where it runs, and the shared responsibility model decides who secures what.",
  keywords: ["cloud computing", "iaas", "paas", "saas", "serverless", "region", "availability zone", "shared responsibility", "managed service", "elasticity", "high availability", "vendor lock-in"],
  tags: ["cloud", "infrastructure", "devops"],
  estMinutes: 16,
  topics: ["dev-cloud-computing-fundamentals"],
  prerequisites: [],
  related: ["note:cloud-aws-overview", "note:cloud-gcp-overview", "note:cloud-azure-overview", "note:cloud-security", "note:cloud-iam", "map:cloud-track", "klib:dev-deployment"],
  status: "published",
  covers: { notes: ["cloud-aws-overview", "cloud-gcp-overview", "cloud-azure-overview", "cloud-compute"] },

  learn: [
    "What makes something \"cloud\": on-demand, self-service, elastic, metered resources.",
    "How IaaS, PaaS, SaaS (and serverless) differ in what you manage versus what the provider manages.",
    "What regions and availability zones are, and how spreading across zones keeps a service up.",
    "Who is responsible for which security tasks under the shared responsibility model.",
    "Why managed services are usually the default, and what you give up for them.",
  ],
  definition:
    "**Cloud computing** is renting computing resources (servers, storage, databases, networks, and higher-level services) from a provider over the network, **on demand** and **self-service**, paying for what you use. Resources are created through an API or console in minutes, scaled up and down as load changes (**elasticity**), and run in the provider's data centres, grouped into **regions** made of isolated **availability zones**.",
  why:
    "Buying servers means guessing capacity months ahead, paying for it whether used or not, and running hardware, power, networking and patching yourself. The cloud turns that into an API call: start a database for a test and delete it afterwards, add instances when traffic grows, place copies in several zones for resilience. Knowing the service models and the responsibility split tells you what you still have to do yourself, which is the part that causes outages and breaches.",
  analogy:
    "Feeding people: on-premises is growing and cooking everything yourself; IaaS is renting a kitchen (you bring recipes and cook); PaaS is a catering service that cooks your recipe; SaaS is eating at a restaurant. In every case you still decide who gets in the door (your data and access).",
  howItWorks: [
    {
      heading: "Service models: who runs which layer",
      blocks: [
        { type: "bullets", items: [
          "**IaaS** (infrastructure as a service): virtual machines, disks, networks. You manage the OS, runtime and app. Examples: virtual machine services from any major provider.",
          "**PaaS** (platform as a service): you hand over code or a container; the provider runs OS, runtime and scaling. Managed databases and app platforms are PaaS-style.",
          "**SaaS** (software as a service): a finished application you configure and use (email, CRM, a BI tool).",
          "**Serverless / FaaS**: functions or containers that run per request or event and scale to zero; you never see servers, but limits on run time and cold starts apply.",
        ] },
      ],
    },
    {
      heading: "Regions and availability zones",
      blocks: [
        { type: "prose", md: "A **region** is a geographic area (chosen for user latency, data-residency law and service availability). Each region contains several **availability zones**: separate data centres with independent power, cooling and networking, linked by fast private connections. A zone can fail as a unit, so production systems run copies in **at least two zones** behind a load balancer, and managed databases offer multi-zone standby replicas. Surviving a whole-region failure needs a deliberate multi-region design and is much harder." },
      ],
    },
    {
      heading: "Shared responsibility",
      blocks: [
        { type: "prose", md: "The provider is responsible for **security of the cloud**: buildings, hardware, the virtualization layer and the managed parts of each service. You are responsible for **security in the cloud**: your data, identities and permissions, network rules, encryption choices, and everything in the layers you manage. The line moves with the service model, but data and access are always yours." },
        { type: "callout", tone: "warning", title: "Most cloud breaches are configuration", md: "Publicly readable storage buckets, over-broad IAM permissions and leaked access keys are customer-side failures. The provider's controls do not fix them." },
      ],
    },
    {
      heading: "Managed services and trade-offs",
      blocks: [
        { type: "prose", md: "A **managed service** (managed PostgreSQL, object storage, queues, container platforms) hands patching, backups, replication and failover to the provider. That is usually the right default for small teams. The costs: less control over versions and settings, provider-specific APIs that make moving harder (**lock-in**), and spending that grows silently unless resources are tagged, sized and cleaned up." },
        { type: "callout", tone: "tip", title: "Treat infrastructure as code", md: "Declare resources in files (Terraform/OpenTofu, CloudFormation, Bicep, Pulumi) kept in Git and applied by CI, instead of clicking in the console. Environments become reproducible and reviewable." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "One region, three availability zones",
        desc: "Users reach a regional load balancer in region eu-example-1. It sends traffic to app instances in zone a, zone b and zone c. A managed database runs its primary in zone a with a standby replica in zone b. Object storage is a regional service replicated across zones. If zone a fails, the load balancer uses zones b and c and the database fails over to the standby.",
        provenance: "conceptual",
        direction: "down",
        groups: [
          { id: "region", label: "Region (e.g. eu-example-1)", tone: "definition", style: "dashed" },
          { id: "za", label: "Zone a", tone: "result" },
          { id: "zb", label: "Zone b", tone: "result" },
          { id: "zc", label: "Zone c", tone: "result" },
        ],
        nodes: [
          { id: "users", label: "Users", shape: "actor" },
          { id: "lb", label: "Regional load balancer", shape: "pill", group: "region" },
          { id: "s3", label: "Object storage", sub: "regional, replicated", shape: "db", group: "region" },
          { id: "a1", label: "App instance", shape: "service", group: "za" },
          { id: "dbp", label: "DB primary", shape: "db", tone: "result", group: "za" },
          { id: "b1", label: "App instance", shape: "service", group: "zb" },
          { id: "dbs", label: "DB standby", shape: "db", group: "zb" },
          { id: "c1", label: "App instance", shape: "service", group: "zc" },
        ],
        edges: [
          { from: "users", to: "lb", label: "HTTPS" },
          { from: "lb", to: "a1" },
          { from: "lb", to: "b1" },
          { from: "lb", to: "c1" },
          { from: "dbp", to: "dbs", label: "synchronous replication", style: "dashed" },
          { from: "b1", to: "dbp", label: "SQL" },
          { from: "c1", to: "s3", label: "files" },
        ],
        steps: [
          { label: "Step 1: one regional entry point spreads traffic", show: ["users", "lb"] },
          { label: "Step 2: identical instances in separate zones", show: ["a1", "b1", "c1"] },
          { label: "Step 3: the managed database keeps a standby in another zone", show: ["dbp", "dbs"] },
          { label: "Step 4: regional services such as object storage span zones", show: ["s3"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Service models at a glance",
      columns: [{ title: "IaaS", tone: "definition" }, { title: "PaaS", tone: "advanced" }, { title: "SaaS", tone: "result" }],
      rows: [
        { label: "You provide", cells: ["OS images, runtime, app, config", "Code or container, config", "Configuration and data"] },
        { label: "Provider runs", cells: ["Hardware, virtualization, network", "+ OS, runtime, scaling, patching", "The whole application"] },
        { label: "Control", cells: ["Most", "Medium", "Least"] },
        { label: "Operational work", cells: ["Most", "Medium", "Least"] },
        { label: "Typical example", cells: ["Virtual machines and disks", "Managed PostgreSQL, app platforms", "Email, CRM, BI tools"] },
      ],
      note: "Always yours, in every model: your data, who can access it, and how it is configured.",
    },
  ],
  examples: [
    {
      title: "The shared responsibility split, as data",
      lang: "python",
      code: `LAYERS = ["data and access", "application code", "runtime and OS", "virtual machines", "physical hardware"]
PROVIDER_FROM = {"on-premises": 5, "IaaS": 3, "PaaS": 2, "SaaS": 1}  # first layer the provider runs

def owner(model, layer):
    return "provider" if LAYERS.index(layer) >= PROVIDER_FROM[model] else "you"

print("layer".ljust(18) + "".join(m.ljust(13) for m in PROVIDER_FROM).rstrip())
for layer in LAYERS:
    print(layer.ljust(18) + "".join(owner(m, layer).ljust(13) for m in PROVIDER_FROM).rstrip())`,
      run: "cpython",
      output: {
        kind: "text",
        text: `layer             on-premises  IaaS         PaaS         SaaS
data and access   you          you          you          you
application code  you          you          you          provider
runtime and OS    you          you          provider     provider
virtual machines  you          provider     provider     provider
physical hardware you          provider     provider     provider`,
      },
      walkthrough: [
        { lines: [1, 2], md: "The stack from top (closest to you) to bottom, and for each model the first layer the provider takes over. On-premises: none (index 5 is past the end)." },
        { lines: [4, 5], md: "A layer belongs to the provider when it sits at or below the hand-over point." },
        { lines: [7, 9], md: "The printed grid shows the line moving up as you go from IaaS to SaaS, and the top row staying \"you\" in every column: data and access are never outsourced. (Simplified: real services split some layers, such as network rules.)" },
      ],
    },
    {
      title: "Why spread instances across availability zones",
      lang: "python",
      code: `def survivors(placement, failed_zone):
    return [name for name, zone in placement.items() if zone != failed_zone]

placements = {
    "one zone": {"app-1": "zone-a", "app-2": "zone-a", "app-3": "zone-a"},
    "three zones": {"app-1": "zone-a", "app-2": "zone-b", "app-3": "zone-c"},
}
for label, placement in placements.items():
    left = survivors(placement, failed_zone="zone-a")
    status = "still serving" if left else "OUTAGE"
    print(f"{label}: zone-a fails -> {len(left)} of 3 running {left} {status}")`,
      run: "cpython",
      output: {
        kind: "text",
        text: `one zone: zone-a fails -> 0 of 3 running [] OUTAGE
three zones: zone-a fails -> 2 of 3 running ['app-2', 'app-3'] still serving`,
      },
      walkthrough: [
        { lines: [1, 2], md: "A zone failure takes out every instance placed in that zone." },
        { lines: [4, 7], md: "The same three instances, placed two ways: all in one zone, or one per zone." },
        { lines: [8, 11], md: "With one zone, losing zone-a is a full outage. Spread across three zones, two instances keep serving (the remaining capacity must be enough for the load, so plan headroom)." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Assuming the provider secures everything",
      wrong: { md: "\"It's on a major cloud, so the data is safe\" while a storage bucket allows public reads." },
      right: { md: "Block public access by default, grant least-privilege IAM roles, encrypt, and review access regularly." },
      why: "Under shared responsibility, data, identities and configuration are always the customer's job.",
    },
    {
      title: "Running production in a single zone",
      wrong: { md: "One VM and one database instance in one availability zone." },
      right: { md: "At least two instances in different zones behind a load balancer, and a multi-zone managed database." },
      why: "Zones fail as units; a single-zone deployment turns a zone incident into your outage.",
    },
    {
      title: "Long-lived access keys in code",
      wrong: { lang: "python", code: "client = make_client(access_key=\"AKIA...\", secret=\"...\")" },
      right: { md: "Use the platform's workload identity (roles attached to the VM, container or function) or short-lived credentials from a secret manager." },
      why: "Keys in code end up in Git history and logs; attached roles rotate automatically and can be scoped narrowly.",
    },
    {
      title: "Lifting a server into the cloud and forgetting it",
      wrong: { md: "Creating resources by hand in the console, untagged, never resized or deleted." },
      right: { md: "Define resources as code, tag them by owner and environment, and delete test environments when done." },
      why: "Cloud spending grows with every forgotten resource, and hand-made environments cannot be reproduced.",
    },
  ],
  whenToUse: [
    "Workloads with variable or unknown load that benefit from scaling up and down.",
    "Teams that want managed databases, queues and storage instead of operating them.",
    "Short-lived environments: test databases, CI runners, data processing jobs that start and stop.",
  ],
  whenNotToUse: [
    "Strict data-residency or hardware requirements the provider cannot meet in an acceptable region.",
    "Steady, predictable, very large workloads where the team already runs its own hardware well; compare total cost and effort honestly before moving.",
  ],
  interview: [
    { q: "Explain IaaS, PaaS and SaaS with an example of each.", a: "IaaS: you rent virtual machines and networks and manage the OS and app. PaaS: you deploy code or containers (or use a managed database) and the provider runs OS, runtime and scaling. SaaS: you use finished software such as email or a CRM. Control and operational work decrease from IaaS to SaaS.", level: "Beginner" },
    { q: "What is the shared responsibility model?", a: "The provider secures the cloud itself (facilities, hardware, virtualization, managed service internals); the customer secures what they put in it (data, IAM, network rules, encryption settings, and OS/app in the layers they manage). The split moves with the service model; data and access stay with the customer.", level: "Beginner" },
    { q: "Region vs availability zone?", a: "A region is a geographic area with its own set of services; an availability zone is one of several isolated data-centre groups inside a region with independent power and networking. Deploy across zones for high availability; across regions for disaster recovery or latency.", level: "Beginner" },
    { q: "Why prefer managed services, and what is the downside?", a: "They move patching, backups, replication and failover to the provider, so a small team runs reliable infrastructure. Downsides: less control, provider-specific features that create lock-in, and costs that need active management.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:cloud-security", label: "Theory note: cloud security (shared responsibility, KMS, secrets)", href: "/notes/cloud-security" },
    { entryId: "note:cloud-iam", label: "Theory note: cloud IAM", href: "/notes/cloud-iam" },
    { entryId: "note:cloud-compute", label: "Theory note: cloud compute (VMs, containers, serverless)", href: "/notes/cloud-compute" },
    { entryId: "note:cloud-networking", label: "Theory note: cloud networking", href: "/notes/cloud-networking" },
    { entryId: "note:cloud-aws-overview", label: "Theory note: AWS overview", href: "/notes/cloud-aws-overview" },
    { entryId: "map:cloud-track", label: "Mind map: cloud computing for data engineers", href: "/mindmaps/cloud-track" },
  ],
  practice: [
    { kind: "project", ref: "end-to-end-pipeline", href: "/projects-lab/end-to-end-pipeline", label: "Project: end-to-end pipeline" },
    { kind: "daily", ref: "e122", href: "/daily/engineer/day/122", label: "Daily e122: configuration and secrets" },
  ],
  revision: [
    "Cloud = on-demand, self-service, elastic, metered resources via API.",
    "IaaS (VMs) to PaaS (platform runs your code) to SaaS (finished app): less control, less operations.",
    "Region = geography; availability zone = isolated data centres inside it; run production in 2+ zones.",
    "Provider secures the cloud; you secure what is in it. Data and access are always yours.",
    "Managed services by default; watch lock-in and cost; define infrastructure as code.",
  ],
  keyTerms: [
    { term: "Elasticity", md: "Adding and removing capacity automatically as demand changes." },
    { term: "Availability zone", md: "An isolated location inside a region with independent power, cooling and networking." },
    { term: "Managed service", md: "A service whose servers, patching, backups and failover the provider operates." },
    { term: "Infrastructure as code", md: "Declaring cloud resources in version-controlled files applied by tools, instead of manual console changes." },
  ],
  references: [
    "NIST SP 800-145: The NIST Definition of Cloud Computing",
    "AWS documentation: Shared Responsibility Model",
    "Microsoft Azure documentation: Shared responsibility in the cloud",
    "Google Cloud documentation: Geography and regions",
  ],
});
