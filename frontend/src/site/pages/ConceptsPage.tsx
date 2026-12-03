import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Container, PageHeader } from "../components/ui";
import { LinkRows } from "../components/Figure";
import { Seo, breadcrumbs } from "../lib/seo";

export function ConceptsPage() {
  const { data } = usePage();
  const guides = data.guides ?? [];
  return (
    <Container>
      <Seo
        title="SQL Concepts Explained — Joins, GROUP BY, CTEs, Subqueries"
        description="Clear SQL concept guides with PostgreSQL examples: every join type, GROUP BY vs HAVING, CTEs, correlated subqueries, UNION vs UNION ALL, NULL handling and more."
        path="/concepts"
        jsonLd={[breadcrumbs([{ name: "Home", path: "/" }, { name: "Concepts", path: "/concepts" }])]}
      />
      <PageHeader
        eyebrow="Learn"
        title="SQL concept guides"
        intro="Short, example-driven explanations of the patterns interviewers test. Each guide links to practice questions."
      />
      <LinkRows noun="guide" items={guides.map((g) => ({ key: g.slug, to: `/concepts/${g.slug}`, title: <h2 className="inline">{g.title}</h2>, note: g.description }))}
        renderLink={(it, cls) => <Link to={it.to} className={cls}>{it.title}</Link>} />
    </Container>
  );
}
