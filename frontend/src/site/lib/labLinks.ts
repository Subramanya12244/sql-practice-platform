/**
 * Related practice across the lab generations (E-12). DataForge has older guided tools and the Phase 6 lab side by side; every
 * route stays, and each page links its counterparts with one line on how they differ. Descriptions carry no counts, so they
 * cannot drift from the content (counts live in the content registry).
 */
export type LabGroup = "debugging" | "business-sql" | "data-quality";

export interface LabLink { to: string; title: string; how: string }

export const LAB_GROUPS: Record<LabGroup, { title: string; links: LabLink[] }> = {
  debugging: {
    title: "Debugging practice",
    links: [
      { to: "/lab/debug", title: "Debugging challenges", how: "SQL and Python bugs on the lab datasets; hidden data checks the fix" },
      { to: "/debug-lab", title: "Pipeline debugging lab", how: "the older guided lab: small Python pipelines with a diagnosis step" },
    ],
  },
  "business-sql": {
    title: "Business SQL practice",
    links: [
      { to: "/lab/cases", title: "SQL case studies", how: "stakeholder questions on the realistic lab datasets, checked against a reference query" },
      { to: "/scenarios", title: "Business scenarios", how: "shorter SQL scenarios on the practice databases" },
      { to: "/de-scenarios", title: "Data engineering scenarios", how: "pipeline problems: upserts, late data, retries, reconciliation" },
    ],
  },
  "data-quality": {
    title: "Data quality practice",
    links: [
      { to: "/dq-exercises", title: "Data quality exercises", how: "graded: find and fix messy data across five quality dimensions" },
      { to: "/data-quality", title: "Data quality lab", how: "build your own validation rules and run them on a dataset (not graded)" },
      { to: "/data-profiler", title: "Data profiler", how: "profile a CSV of your own: types, missing values, duplicates, outliers" },
      { to: "/lab/pipeline", title: "Pipeline playground", how: "a validate stage inside a full extract-to-analyse pipeline" },
    ],
  },
};

/** The other pages of a group, for the page at `current`. */
export const relatedLabLinks = (group: LabGroup, current: string): LabLink[] => LAB_GROUPS[group].links.filter((l) => l.to !== current);
