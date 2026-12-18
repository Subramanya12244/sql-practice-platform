/**
 * Handwritten-notes progress per category on /knowledge-library (Agent D). Data: content/klib/generated/dual-progress.json,
 * written by `npm run klib:index` from the note files and the in-scope printed sources (lib/dual/status.ts). Synchronous, so
 * the prerender and hydration agree.
 *
 * - Learner view (every build): per category, "N of T" with handwritten notes and the number coming soon. It never names
 *   internal statuses and never gives a date.
 * - Maintainer view: total, published, in review (review + draft), not started and completion %. Rendered ONLY in a
 *   VITE_DF_DUAL_PREVIEW=1 build or the dev server. In a production build `SHOW_MAINTAINER` is the constant `false`, so the
 *   table and dual-progress-internal.json are removed from the bundle and never prerendered.
 */
import { learner } from "../../../content/klib/generated/dual-progress.json";
import { DUAL_PREVIEW } from "../../../lib/dual/registry";
import { DUAL_CATEGORIES, completionPct, type LearnerCounts, type MaintainerCounts } from "../../../lib/dual/status";
import { SectionShell } from "../../learn/SectionShell";
import css from "./progress.css?inline";

const SHOW_MAINTAINER: boolean = DUAL_PREVIEW || import.meta.env.DEV;
/** Internal counts: imported only inside the SHOW_MAINTAINER branch, so a production bundle has none (dist-checked). */
const MAINTAINER: MaintainerCounts[] = SHOW_MAINTAINER
  ? (Object.values(import.meta.glob("../../../content/klib/generated/dual-progress-internal.json", { eager: true, import: "maintainer" }))[0] as MaintainerCounts[] | undefined) ?? []
  : [];
const LABEL = new Map(DUAL_CATEGORIES.map((c) => [c.id, c.label]));
const fmt = (n: number) => n.toLocaleString("en-US");
const pctText = (p: number) => `${p}%`;

function Maintainer({ rows }: { rows: (LearnerCounts & MaintainerCounts)[] }) {
  const sum = (k: "total" | "published" | "review" | "draft" | "notStarted") => rows.reduce((n, r) => n + r[k], 0);
  return (
    <div className="dpg__mt" data-testid="dual-progress-maintainer">
      <table className="dpg__table">
        <caption>Maintainer view ({DUAL_PREVIEW ? "preview build" : "dev server"}; not in production builds)</caption>
        <thead>
          <tr><th scope="col">Category</th><th scope="col">Sources</th><th scope="col">Published</th><th scope="col">In review</th><th scope="col">Not started</th><th scope="col">Complete</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-cat={r.id}>
              <th scope="row">{LABEL.get(r.id)}</th>
              <td>{fmt(r.total)}</td><td>{fmt(r.published)}</td>
              <td>{fmt(r.review + r.draft)}{r.draft ? ` (${r.draft} draft)` : ""}</td>
              <td>{fmt(r.notStarted)}</td><td>{pctText(completionPct(r.published, r.total))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">All</th><td>{fmt(sum("total"))}</td><td>{fmt(sum("published"))}</td>
            <td>{fmt(sum("review") + sum("draft"))}{sum("draft") ? ` (${sum("draft")} draft)` : ""}</td>
            <td>{fmt(sum("notStarted"))}</td><td>{pctText(completionPct(sum("published"), sum("total")))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function DualProgress() {
  const rows = learner as LearnerCounts[];
  const total = rows.reduce((n, r) => n + r.total, 0);
  const published = rows.reduce((n, r) => n + r.published, 0);
  return (
    <SectionShell id="klib-dual-progress-heading" title="Handwritten notes by category" eyebrow={{ table: "library", column: "handwritten_notes", type: "count" }}
      note={<>Every topic keeps its original printed theory. Topics marked “Coming soon” open their printed page; {fmt(published)} of {fmt(total)} topics also have handwritten notes.</>}>
      <div className="dpg" data-testid="dual-progress">
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <ul className="dpg__list" aria-label="Handwritten notes by category">
          {rows.map((r) => {
            const soon = r.total - r.published;
            return (
              <li key={r.id} className="dpg__row" data-cat={r.id} data-total={r.total} data-published={r.published} data-soon={soon}>
                <span className="dpg__name">{LABEL.get(r.id)}</span>
                <span className="dpg__count"><strong>{fmt(r.published)}</strong> of {fmt(r.total)} with handwritten notes</span>
                <span className="dpg__soon">{fmt(soon)} coming soon</span>
                <span className="dpg__bar" aria-hidden="true"><span style={{ width: `${completionPct(r.published, r.total)}%` }} /></span>
              </li>
            );
          })}
        </ul>
        {SHOW_MAINTAINER && MAINTAINER.length === rows.length && <Maintainer rows={rows.map((r, i) => ({ ...r, ...MAINTAINER[i] }))} />}
      </div>
    </SectionShell>
  );
}

export default DualProgress;
