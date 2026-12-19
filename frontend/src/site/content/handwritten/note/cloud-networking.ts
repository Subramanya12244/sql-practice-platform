import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/cloud/cloud-networking.md (/notes/cloud-networking). Converter TD2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cloud-networking",
  sourceHash: "3df94038b1fd",
  title: "Networking fundamentals: why the job can't reach the database",
  summary: "Cloud networking for data pipelines on AWS, Azure and Google Cloud: VPCs and VNets, CIDR ranges and subnets, public versus private subnets and NAT, security groups and firewall rules, private endpoints and their DNS, hybrid links, and how to debug a connection timeout.",
  author: "TD2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD2", notes: ["Content: passed. The added fact that providers reserve a few addresses per subnet is correct (AWS and Azure reserve 5, Google Cloud 4). The ipaddress example output was verified by the gate. The private-subnet diagram and the before/after NAT diagram match the printed text. CLI and YAML are verbatim, and the annotation lines are right. Public/private subnets and SG vs NACL are carried in the comparison grid.", "Visual: passed. No PDF or DOM findings.", "Checks: printed .md read side by side in full; code verbatim; every annotation and walkthrough line counted; every diagram edge checked against the source flow; gate handwrittenNotes -t note:cloud-networking passed; static check 0 broken/longLines/crowded; PDF check 0 missing headings/code lines, no blank pages; lead DOM JSON 390/1280 light/dark bad [] (no overflow, clipping, contrast, heading or console issues)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: the route decides security and cost",
      kicker: "1",
      covers: ["Introduction", "Why it matters"],
      blocks: [
        { type: "callout", tone: "warning", title: "The most common non-code failure", md: "\"The job **can't reach the database**.\" A few networking building blocks let you **debug** it and design **private, cheaper** data paths." },
        {
          type: "glossary",
          items: [
            { term: "Security", md: "Does the traffic cross the **public internet** or not?" },
            { term: "Reliability", md: "Which links and gateways sit on the path?" },
            { term: "Cost", md: "**NAT** and **cross-region or internet egress** are charged **per GB**, and pipelines move large volumes.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "definition",
      heading: "Definition: the building blocks per cloud",
      kicker: "2",
      layout: "wide",
      covers: ["Definition"],
      blocks: [
        {
          type: "comparison",
          title: "Networking concepts on three clouds",
          rowHeader: "Concept",
          columns: [{ title: "AWS" }, { title: "Azure" }, { title: "Google Cloud" }],
          rows: [
            { label: "Private network", cells: ["VPC (regional)", "VNet (regional)", "VPC (**global**, subnets regional)"] },
            { label: "Subnet", cells: ["Per availability zone", "Per VNet, spans zones", "Per region"] },
            { label: "Instance firewall", cells: ["Security groups (stateful)", "Network security groups", "VPC firewall rules / policies"] },
            { label: "Outbound internet for private hosts", cells: ["NAT gateway", "NAT Gateway", "Cloud NAT"] },
            { label: "Private access to managed services", cells: ["VPC endpoints (gateway for S3/DynamoDB, interface via PrivateLink)", "Private endpoints (Private Link), service endpoints", "Private Google Access, Private Service Connect"] },
            { label: "Network-to-network", cells: ["VPC peering, Transit Gateway", "VNet peering, Virtual WAN", "VPC peering, Network Connectivity Center"] },
            { label: "Hybrid", cells: ["Site-to-Site VPN, Direct Connect", "VPN Gateway, ExpressRoute", "Cloud VPN, Cloud Interconnect"] },
          ],
          note: "The printed note's definition table, as a grid.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: ranges, subnets, firewalls, endpoints, DNS",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "A private ETL subnet and its two exits",
            desc: "Inside one network, the ETL job sits in a private subnet with no inbound route from the internet. For outbound calls it goes through a NAT gateway in the public subnet, which routes to the internet gateway. For storage it uses a private endpoint: the managed service on a private IP in the network. Private DNS resolves the service hostname to that private IP.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "pub", label: "public subnet", tone: "warning" },
              { id: "priv", label: "private subnet", tone: "definition" },
            ],
            nodes: [
              { id: "etl", label: "ETL job", sub: "no inbound from internet", group: "priv", shape: "service" },
              { id: "pe", label: "private endpoint", sub: "storage on a private IP", group: "priv", tone: "result" },
              { id: "dns", label: "private DNS", sub: "name to private IP", shape: "note" },
              { id: "nat", label: "NAT gateway", group: "pub" },
              { id: "igw", label: "internet gateway" },
              { id: "net", label: "internet", shape: "pill" },
            ],
            edges: [
              { from: "etl", to: "pe", label: "storage traffic" },
              { from: "dns", to: "pe", label: "resolves to", style: "dashed" },
              { from: "etl", to: "nat", label: "outbound only" },
              { from: "nat", to: "igw" },
              { from: "igw", to: "net" },
            ],
            caption: "Public subnets route to an **internet gateway**; private subnets reach out **via NAT**. A private endpoint only works if the job **resolves the hostname to the private IP**.",
          },
        },
        {
          type: "glossary",
          items: [
            { term: "CIDR range", md: "A network's addresses, e.g. `10.20.0.0/16`, split into subnets such as `10.20.1.0/24`." },
            { term: "Security groups / NSGs / firewall rules", md: "Allow traffic by **port, protocol and source**. Security groups are **stateful**: return traffic is allowed automatically.", tone: "definition" },
            { term: "Private endpoint", md: "A managed service (storage, warehouse, Key Vault) on a **private IP** in your network, with private DNS resolving the service name to it." },
          ],
        },
        {
          type: "example",
          example: {
            title: "CIDR ranges and the peering rule",
            lang: "python",
            code: "import ipaddress\n\nvpc = ipaddress.ip_network(\"10.20.0.0/16\")\nsubnet = ipaddress.ip_network(\"10.20.1.0/24\")\nprint(vpc, \"addresses:\", vpc.num_addresses)\nprint(subnet, \"addresses:\", subnet.num_addresses, \"inside VPC:\", subnet.subnet_of(vpc))\n\na = ipaddress.ip_network(\"10.0.0.0/16\")\nb = ipaddress.ip_network(\"10.0.0.0/16\")\nc = ipaddress.ip_network(\"10.1.0.0/16\")\nprint(\"a, b overlap:\", a.overlaps(b), \"| can peer:\", not a.overlaps(b))\nprint(\"a, c overlap:\", a.overlaps(c), \"| can peer:\", not a.overlaps(c))",
            run: "cpython",
            output: { kind: "text", text: "10.20.0.0/16 addresses: 65536\n10.20.1.0/24 addresses: 256 inside VPC: True\na, b overlap: True | can peer: False\na, c overlap: False | can peer: True" },
            walkthrough: [
              { lines: [3, 6], md: "The printed ranges: a `/16` network holds 65,536 addresses; the `/24` subnet holds 256 of them." },
              { lines: [8, 10], md: "Two VPCs on `10.0.0.0/16` (the exercise) and one on `10.1.0.0/16`." },
              { lines: [11, 12], md: "Peered networks need **non-overlapping** ranges: only `a` and `c` can peer." },
            ],
            outputNote: "Executed with the Python standard library `ipaddress` module. Cloud providers also reserve a few addresses in every subnet, which this count ignores.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: private paths and a security group rule",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "aws ec2 create-vpc-endpoint --vpc-id vpc-0abc --service-name com.amazonaws.eu-west-1.s3 \\\n  --vpc-endpoint-type Gateway --route-table-ids rtb-0priv1 rtb-0priv2",
          caption: "AWS: an S3 **gateway endpoint** so private subnets reach S3 without NAT, as printed. Not run here.",
          annotations: [
            { line: 1, note: "The S3 service in `eu-west-1`." },
            { line: 2, note: "Gateway type: adds routes to the **private route tables**.", tone: "definition" },
          ],
        },
        {
          type: "code", lang: "text",
          code: "az network private-endpoint create --name pe-lake-dfs --resource-group rg-data \\\n  --vnet-name vnet-data --subnet snet-private \\\n  --private-connection-resource-id $(az storage account show -n acmelake -g rg-data --query id -o tsv) \\\n  --group-id dfs --connection-name lake-dfs",
          caption: "Azure: a private endpoint for a storage account's `dfs` sub-resource, as printed.",
          annotations: [
            { line: 2, note: "Placed in the **private subnet**." },
            { line: 3, note: "Looks up the storage account's resource id." },
            { line: 4, note: "`dfs`: the Data Lake (ADLS Gen2) endpoint.", tone: "definition" },
          ],
        },
        {
          type: "code", lang: "text",
          code: "gcloud compute networks subnets update etl-subnet --region=europe-west1 \\\n  --enable-private-ip-google-access",
          caption: "Google Cloud: enable **Private Google Access** on a subnet, as printed.",
          annotations: [
            { line: 2, note: "VMs **without public IPs** can reach Google APIs." },
          ],
        },
        {
          type: "code", lang: "text",
          code: "DbIngress:\n  Type: AWS::EC2::SecurityGroupIngress\n  Properties:\n    GroupId: !Ref DatabaseSG\n    IpProtocol: tcp\n    FromPort: 5432\n    ToPort: 5432\n    SourceSecurityGroupId: !Ref EtlJobSG",
          caption: "A security group rule as IaC (CloudFormation YAML): PostgreSQL **only from the ETL security group**, as printed.",
          annotations: [
            { line: 4, note: "The rule is added to the **database** security group." },
            { line: 6, note: "Only port **5432** (PostgreSQL)." },
            { line: 8, note: "Source is a **security group**, not an IP range.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: debugging a Glue-to-RDS timeout",
      kicker: "5",
      covers: ["Examples"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Same network?", md: "Is the Glue connection in the **same VPC** and a subnet that **routes to the database subnet**?" },
            { title: "Database firewall", md: "Does the database security group allow **port 5432 from the Glue security group**?" },
            { title: "Glue's own rule", md: "Does the Glue security group have the **self-referencing rule** Glue requires?" },
            { title: "Other services", md: "Does the job also need **S3**? Then the subnet needs an **S3 endpoint or NAT**." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Read the error before the config",
            desc: "If the connection timed out, the problem is the network path or a firewall. If the connection was refused or password authentication failed, the network worked: you reached the host, so look at the database itself.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "err", label: "which error?", shape: "diamond" },
              { id: "path", label: "network path or firewall", tone: "warning" },
              { id: "host", label: "you reached the host", sub: "check the database side", tone: "result" },
            ],
            edges: [
              { from: "err", to: "path", label: "timed out" },
              { from: "err", to: "host", label: "refused / auth failed" },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: hybrid ingestion over private paths",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Only SaaS calls leave through NAT",
            desc: "An on-premises database connects over a VPN or a dedicated link (Direct Connect, ExpressRoute or Interconnect) to ETL compute in a private subnet. From there, object storage is reached through a private or VPC endpoint, and the warehouse through its private endpoint. Only calls to external SaaS APIs go out through NAT.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "onprem", label: "on-premises database", shape: "db" },
              { id: "hybrid", label: "VPN or dedicated link", sub: "e.g. ExpressRoute" },
              { id: "priv", label: "private subnet", sub: "ETL compute", tone: "definition" },
              { id: "pe", label: "private / VPC endpoint" },
              { id: "storage", label: "object storage", shape: "db" },
              { id: "wh", label: "warehouse", sub: "private endpoint", shape: "db", tone: "result" },
              { id: "nat", label: "NAT", sub: "for external APIs", tone: "warning" },
              { id: "api", label: "SaaS APIs", shape: "pill" },
            ],
            edges: [
              { from: "onprem", to: "hybrid" },
              { from: "hybrid", to: "priv" },
              { from: "priv", to: "pe" },
              { from: "pe", to: "storage" },
              { from: "priv", to: "wh" },
              { from: "priv", to: "nat" },
              { from: "nat", to: "api" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. Dedicated links: Direct Connect, ExpressRoute, Interconnect.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: 2 TB a night, off the NAT",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "A nightly Spark job in **private subnets** reads **2 TB from S3**." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same data, cheaper route",
            desc: "Before: the Spark job reaches S3 through a NAT gateway, which charges per GB processed. After: an S3 gateway endpoint routes the same traffic privately, removing the NAT processing charge for that traffic.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "spark", label: "Spark job", sub: "private subnets" },
              { id: "nat", label: "NAT gateway", sub: "charged per GB", tone: "warning" },
              { id: "gw", label: "S3 gateway endpoint", sub: "private route", tone: "result" },
              { id: "s3", label: "S3", shape: "db" },
            ],
            edges: [
              { from: "spark", to: "nat", label: "before", style: "dashed" },
              { from: "nat", to: "s3", style: "dashed" },
              { from: "spark", to: "gw", label: "after" },
              { from: "gw", to: "s3" },
            ],
          },
        },
        { type: "margin", tone: "advanced", md: "**Azure private endpoints** and **Private Google Access** solve the same problem on the other clouds, though their **pricing mechanisms differ**." },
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
            "**Overlapping CIDR ranges** that block later peering or hybrid links.",
            "Opening **`0.0.0.0/0` on database ports** to \"make it work\".",
            "Sending large S3/GCS/ADLS traffic **through NAT** instead of private endpoints.",
            "Forgetting **private DNS** for private endpoints.",
            "Putting compute and storage in **different regions**.",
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
            "Keep data, compute and warehouse **in one region**.",
            "**Private endpoints** for storage, warehouses, secret stores and databases.",
            "**Reference security groups** instead of IP ranges where possible.",
            "**Dedicated links** (Direct Connect, ExpressRoute, Interconnect) for large steady hybrid transfers.",
            "Turn on **flow logs** to debug connectivity.",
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
        "What is the difference between a public and a private subnet?",
        "What is a VPC endpoint / private endpoint?",
        "Security group vs network ACL on AWS?",
        "How do you connect a cloud pipeline to an on-premises database?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Two VPCs both use 10.0.0.0/16. Can you peer them?", md: "**No.** Peered networks need **non-overlapping** address ranges. Plan CIDRs up front." },
            { title: "A job in a private subnet must call a public SaaS API. What does it need?", md: "A **NAT** route (NAT gateway, Cloud NAT or Azure NAT Gateway) for outbound traffic, plus firewall rules **allowing egress**." },
            { title: "A private endpoint exists but the job still uses a public IP. Likely cause?", md: "**DNS.** The private DNS zone is not linked to the network, so the hostname resolves to the public address." },
            { title: "What is a VPC endpoint / private endpoint?", md: "A **private path** from your network to a managed service: traffic stays on the provider's network and the service can be locked to that path. AWS **gateway** endpoints cover S3 and DynamoDB; **interface** endpoints (PrivateLink) and Azure private endpoints give the service a **private IP**." },
            { title: "How do you connect a cloud pipeline to an on-premises database?", md: "**Site-to-site VPN** for modest volume, or a **dedicated link** (Direct Connect, ExpressRoute, Cloud Interconnect). Allow the cloud subnet in on-prem firewalls and set up **DNS**. ADF can also use a **self-hosted integration runtime** inside the data centre." },
          ],
        },
        {
          type: "comparison",
          title: "Two pairs interviewers ask about",
          columns: [{ title: "First" }, { title: "Second" }],
          rows: [
            { label: "Public vs private subnet", cells: ["**Public**: route to an internet gateway; resources with public IPs are reachable", "**Private**: no such route; resources reach the internet **only outbound via NAT**, if at all"] },
            { label: "Security group vs network ACL (AWS)", cells: ["**Security group**: stateful, attaches to network interfaces, **allow rules only**", "**Network ACL**: stateless, attaches to subnets, **allow and deny** rules"] },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "VPC / VNet / VPC (global on Google Cloud).",
    "Private subnets + NAT for outbound.",
    "Security groups, NSGs, firewall rules.",
    "Private endpoints keep storage traffic private and off NAT.",
    "Plan non-overlapping CIDRs.",
    "Timeout = network path; refused/auth error = reached host.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn natively as the hybrid architecture diagram in section 6 with the same nodes and edges." }],
});
