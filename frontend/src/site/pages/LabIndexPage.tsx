import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Container, PageHeader } from "../components/ui";
import { RowCount, SchemaEyebrow } from "../components/ledger";
import { NAV_GROUPS, splitItems, type NavItem } from "../lib/navigation";
import { Seo } from "../lib/seo";

/**
 * `/lab`: the Labs index (owner decision D13). Built from the navigation's Labs group, so every lab listed in the menu is listed
 * here and nothing is typed twice. Main labs first, then the other tools, each as a ruled row (forged ledger: no cards).
 */
export function LabIndexPage() {
  const labs = NAV_GROUPS.find((g) => g.id === "labs");
  const { main, more } = labs ? splitItems(labs) : { main: [], more: [] };
  const rows = (items: NavItem[]) => items.filter((i) => i.to !== "/lab");
  return (
    <Container className="pb-16">
      <Seo
        title="Labs: datasets, case studies, pipelines, data quality and debugging"
        description="Hands-on data engineering labs that run in your browser: business datasets, SQL case studies, a pipeline playground, an ETL builder, data quality exercises and debugging challenges."
        path="/lab"
      />
      <PageHeader eyebrow="Labs" title="Labs" intro="Work on realistic data: explore a dataset, answer business questions in SQL, build and run a pipeline, fix data quality and debug broken code. Everything runs in your browser." />
      <LabList id="labs-main" eyebrow="main labs" items={rows(main)} />
      <LabList id="labs-more" eyebrow="more tools" items={rows(more)} />
    </Container>
  );
}

function LabList({ id, eyebrow, items }: { id: string; eyebrow: string; items: NavItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="rule-heavy mt-10 pt-4">
      <SchemaEyebrow as="p">{eyebrow}</SchemaEyebrow>
      <h2 id={id} className="sr-only">{eyebrow}</h2>
      <ul className="mt-3">
        {items.map((i) => (
          <li key={i.to} className="border-b border-surface-border">
            <Link to={i.to} className="group grid gap-1 py-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto] sm:items-baseline sm:gap-6">
              <span className="font-medium text-ink group-hover:underline group-hover:underline-offset-2">{i.label}</span>
              <span className="text-sm text-ink-muted">{i.desc ?? ""}</span>
              <ArrowRight className="hidden h-4 w-4 text-ink-faint sm:block" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <RowCount count={items.length} noun="lab" className="mt-3" />
    </section>
  );
}
