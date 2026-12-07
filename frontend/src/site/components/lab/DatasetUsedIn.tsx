import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { loadCapstoneIndex } from "../../lib/projects";

// Case studies name their dataset in their own JSON; only `dataset` and `title` are imported (Vite JSON named exports).
const caseDatasets = import.meta.glob("../../content/cases/*.json", { eager: true, import: "dataset" }) as Record<string, string>;
const caseTitles = import.meta.glob("../../content/cases/*.json", { eager: true, import: "title" }) as Record<string, string>;
const idOf = (path: string) => path.split("/").pop()!.replace(/\.json$/, "");

/** The case studies that use a lab dataset, from the case files themselves. */
export function casesForDataset(slug: string): { id: string; title: string }[] {
  return Object.entries(caseDatasets).filter(([, d]) => d === slug).map(([p]) => ({ id: idOf(p), title: caseTitles[p] ?? idOf(p) })).sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * "Used in" on /datasets/:slug (E-13): the case studies (prerendered) and the capstone projects (loaded after mount) that run on
 * this dataset, so the dataset page links back to the work that uses it.
 */
export function DatasetUsedIn({ slug }: { slug: string }) {
  const cases = casesForDataset(slug);
  const [caps, setCaps] = useState<{ slug: string; title: string }[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadCapstoneIndex().then((all) => { if (live) setCaps(all.filter((c) => c.datasetSlug === slug)); }).catch(() => { if (live) setCaps([]); });
    return () => { live = false; };
  }, [slug]);
  if (!cases.length && caps !== null && !caps.length) return null;
  const link = "font-medium text-ink underline underline-offset-2 hover:decoration-2";
  return (
    <section aria-labelledby="ds-used-in" data-testid="dataset-used-in" className="mt-8 border-y border-surface-border py-3 text-sm">
      <h2 id="ds-used-in" className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">Used in</h2>
      <ul className="mt-1 space-y-1">
        {cases.length > 0 && <li><span className="text-ink-muted">Case studies: </span>{cases.map((c, i) => <span key={c.id}>{i ? ", " : ""}<Link to={`/lab/cases/${c.id}`} className={link}>{c.title}</Link></span>)}</li>}
        {caps && caps.length > 0 && <li><span className="text-ink-muted">Capstone project: </span>{caps.map((c, i) => <span key={c.slug}>{i ? ", " : ""}<Link to={`/projects-lab/${c.slug}`} className={link}>{c.title}</Link></span>)}</li>}
      </ul>
    </section>
  );
}
