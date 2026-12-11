/** api-pagination widget (D2): offset and cursor clients side by side over a feed that changes between pages. */
import { PAGINATION_SCENARIOS, type PageStep, type PageView, type Strategy } from "../../../lib/klib/widgets/apiPagination";
import { DataTable, Tag } from "./parts";
import { WidgetShell, type WidgetProps } from "./WidgetShell";

const NAME: Record<Strategy, string> = { offset: "Offset client (LIMIT/OFFSET)", cursor: "Cursor client (keyset)" };

function Client({ s, view, step }: { s: Strategy; view?: PageView; step: PageStep }) {
  const got = step.collected[s];
  return (
    <div className="klw-card">
      <h4>{NAME[s]}</h4>
      {view ? (
        <>
          <pre className="klw-pre" aria-label="HTTP request">{view.request}</pre>
          <pre className="klw-pre" aria-label="SQL the server runs">{view.sql}</pre>
          <DataTable caption={`Page ${view.page} returned`} columns={["id", "title"]} empty="(no rows: end of feed)"
            rows={view.rows.map((r) => ({ cells: [r.id, r.title], tone: r.duplicate ? "bad" : "ok", status: r.duplicate ? "duplicate: already shown" : "new" }))} />
          {s === "cursor" ? <p className="klw-note">next_cursor: <span className="klw-mono">{view.nextCursor ?? "null"}</span></p> : null}
        </>
      ) : <p className="klw-note">{got.length ? "Finished (or waiting)." : "No request yet."}</p>}
      <p className="klw-note">Collected so far: {got.length ? got.join(", ") : "nothing"}</p>
    </div>
  );
}

export default function ApiPaginationWidget(props: WidgetProps) {
  return (
    <WidgetShell
      {...props}
      id="api-pagination"
      scenarioLabel="What happens between pages"
      scenarios={PAGINATION_SCENARIOS}
      render={(step, i, sc) => {
        const isLast = i === sc.steps.length - 1;
        return (
          <>
            <div className="klw-card">
              <h4>posts table now (newest first){step.change ? <> <Tag tone="warn">{step.change.kind === "insert" ? `post ${step.change.id} inserted` : `post ${step.change.id} deleted`}</Tag></> : null}</h4>
              <p className="klw-mono" style={{ margin: 0 }}>{step.feed.join("  ")}</p>
            </div>
            {isLast ? (
              <div className="klw-grid">
                {(["offset", "cursor"] as Strategy[]).map((s) => {
                  const x = sc.summary[s];
                  const ok = !x.duplicates.length && !x.skipped.length;
                  return (
                    <div className="klw-card" key={s} data-tone={ok ? "ok" : "bad"}>
                      <h4>{NAME[s]} <Tag tone={ok ? "ok" : "bad"}>{ok ? "every row exactly once" : "rows repeated or skipped"}</Tag></h4>
                      <p className="klw-note">Collected: {x.collected.join(", ")}</p>
                      <p className="klw-note">Duplicates: {x.duplicates.join(", ") || "none"}. Skipped: {x.skipped.join(", ") || "none"}.</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="klw-grid">
                <Client s="offset" view={step.offset} step={step} />
                <Client s="cursor" view={step.cursor} step={step} />
              </div>
            )}
          </>
        );
      }}
    />
  );
}
