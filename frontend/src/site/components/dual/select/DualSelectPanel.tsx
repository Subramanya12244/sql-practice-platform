/**
 * Export selection panel (Agent G), on the Knowledge Library hub and subject pages. Choose printed topics for a PDF export:
 * one, many, a course, a module, several courses, every visible result, every visible topic at a difficulty. The selection
 * is local only (lib/dual/selection.ts, `sqlp.dual.selection.v1`) and survives filter changes and reloads.
 *
 * - Bulk actions only ever add from the VISIBLE, filtered list (search text, course, module, difficulty, format), and say
 *   how many they added. Entries that are not printed sources (Visual Notes, library concept notes, datasets, tools) are not
 *   listed here: they go through the study pack.
 * - Renders its controls after mount (the list comes from the browser), so nothing can be typed before hydration.
 * - The export opens the existing Knowledge Library export dialog in its dual-format mode (loaded on demand).
 */
import { useEffect, useId, useMemo, useState, type ComponentType } from "react";
import { Link } from "react-router-dom";
import { Download, X } from "lucide-react";
import { Button } from "../../ui";
import { SectionShell } from "../../learn/SectionShell";
import { matchesQuery } from "../../../lib/klib/filters";
import { DIFFICULTIES, SUBJECT_META, subjectMeta } from "../../../lib/klib/subjects";
import type { Difficulty, KlibSubject } from "../../../lib/klib/types";
import {
  addMessage, atDifficulty, clearSelection, deselect, groupByCourse, inCourse, inModule, isSelectableId, selectEntries, summarize, toggleSelected, useSelection,
  type AddResult, type Selectable, type SelItem,
} from "../../../lib/dual/selection";
import { FORMAT_FILTERS, FormatBadges, matchesFormat, type FormatFilter } from "./FormatBadges";
import type { ExportDialogProps } from "../../klib/export/ExportDialog";
import css from "./select.css?inline";

export interface DualSelectEntry extends Selectable { summary?: string; keywords?: string[]; tags?: string[]; kind?: string }
export interface DualSelectPanelProps {
  /** Every library entry the page has (hub: the search list after mount; subject page: its lite list). Null while loading. */
  entries: readonly DualSelectEntry[] | null;
  /** Subject page: the course is fixed. */
  subject?: KlibSubject;
}

const PAGE = 25;
const label = (c: KlibSubject) => subjectMeta(c).label;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function useDialog() {
  const [Dialog, setDialog] = useState<ComponentType<ExportDialogProps> | null>(null);
  const [req, setReq] = useState<Omit<ExportDialogProps, "onClose"> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const open = (r: Omit<ExportDialogProps, "onClose">) => {
    setErr(null);
    if (Dialog) { setReq(r); return; }
    import("../../klib/export/ExportDialog").then((m) => { setDialog(() => m.default); setReq(r); })
      .catch((e: Error) => setErr(`The export tools could not be loaded: ${e.message}. Check your connection and try again.`));
  };
  return { open, node: <>{Dialog && req && <Dialog {...req} onClose={() => setReq(null)} />}{err && <p role="alert" className="dsel__msg">{err}</p>}</> };
}

function Tray({ list, onExport }: { list: SelItem[]; onExport: () => void }) {
  const sum = summarize(list);
  const groups = useMemo(() => groupByCourse(list.map((i) => ({ ...i, subject: i.course, category: i.module }))), [list]);
  return (
    <div className="dsel__tray" data-testid="dual-tray">
      <h3>Selected for export</h3>
      {!list.length ? (
        <p className="mt-1 text-sm text-ink-muted" data-testid="dual-tray-empty">Nothing selected yet. Tick topics above, or use the select buttons. Your selection stays on this device.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink" role="status" data-testid="dual-tray-count">
            <span className="dsel__n">{sum.count}</span> {sum.count === 1 ? "topic" : "topics"} selected from {plural(sum.courses.length, "course")} and {plural(sum.modules, "module")}: {sum.courses.map(label).join(", ")}.
          </p>
          <div className="dsel__scroll" aria-label="Selected topics, by course and module" role="region">
            {groups.map((g) => g.modules.map((m) => (
              <div key={`${g.course}/${m.module}`} className="dsel__tgroup">
                <p>{label(g.course)} / {m.module} · {m.entries.length}</p>
                <ul className="dsel__rows" style={{ marginTop: "0.25rem" }}>
                  {m.entries.map((i) => (
                    <li key={i.id} className="dsel__trow" data-selected={i.id}>
                      <span className="min-w-0"><Link to={i.href} className="dsel__link">{i.title}</Link> <FormatBadges id={i.id} /></span>
                      <button type="button" className="dsel__x" aria-label={`Remove ${i.title} from the selection`} onClick={() => deselect([i.id])}><X className="h-4 w-4" aria-hidden /></button>
                    </li>
                  ))}
                </ul>
              </div>
            )))}
          </div>
          <div className="dsel__bar">
            <Button className="dsel-44" onClick={onExport} data-testid="dual-export-open"><Download className="h-4 w-4" aria-hidden />Export {plural(sum.count, "topic")}…</Button>
            <Button className="dsel-44" variant="ghost" onClick={clearSelection} data-testid="dual-clear">Clear selection</Button>
          </div>
        </>
      )}
    </div>
  );
}

export function DualSelectPanel({ entries, subject: pinned }: DualSelectPanelProps) {
  const uid = useId();
  const list = useSelection();
  const dialog = useDialog();
  const [mounted, setMounted] = useState(false);
  const [q, setQ] = useState("");
  const [course, setCourse] = useState<KlibSubject | "">("");
  const [module, setModule] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [format, setFormat] = useState<FormatFilter>("");
  const [shown, setShown] = useState(PAGE);
  const [msg, setMsg] = useState("");
  useEffect(() => setMounted(true), []);

  const pool = useMemo(() => (entries ?? []).filter((e) => isSelectableId(e.id) && (!pinned || e.subject === pinned)), [entries, pinned]);
  const c = pinned ?? course;
  const modules = useMemo(() => [...new Set(pool.filter((e) => !c || e.subject === c).map((e) => e.category))].sort((a, b) => a.localeCompare(b)), [pool, c]);
  const visible = useMemo(() => pool.filter((e) => (!c || e.subject === c) && (!module || e.category === module) && (!difficulty || e.difficulty === difficulty)
    && matchesFormat(e.id, format) && matchesQuery({ kind: "concept", subject: e.subject, title: e.title, summary: e.summary ?? "", category: e.category, keywords: e.keywords, tags: e.tags }, q)), [pool, c, module, difficulty, format, q]);
  useEffect(() => { setShown(PAGE); }, [q, course, module, difficulty, format]);
  const selected = useMemo(() => new Set(list.map((i) => i.id)), [list]);
  const groups = useMemo(() => groupByCourse(visible), [visible]);
  const notSelected = (xs: readonly Selectable[]) => xs.filter((e) => !selected.has(e.id)).length;
  const report = (r: AddResult, what: string) => setMsg(addMessage(r, what));
  const filtersOn = !!(q || course || module || difficulty || format);

  return (
    <SectionShell id="dual-select-heading" title="Choose topics to export" eyebrow={{ table: "library", column: "format", type: "export" }}
      note="Pick printed topics from any course, then download them as printed theory, handwritten notes, or both: one merged PDF or a ZIP of separate PDFs. Built in your browser; nothing is uploaded.">
      <div className="dsel" data-testid="dual-select">
        <style dangerouslySetInnerHTML={{ __html: css }} />
        {!mounted || !entries ? (
          <p className="text-sm text-ink-muted" aria-busy="true">Loading the topics you can export…</p>
        ) : (
          <>
            <div className="dsel__filters" data-pinned={pinned ? "" : undefined} role="group" aria-label="Filter the topics">
              <label className="dsel__field">Search topics
                <input type="search" className="dsel__input" value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} placeholder="joins, window functions, decorators" data-testid="dual-filter-q" />
              </label>
              {!pinned && (
                <label className="dsel__field">Course
                  <select className="dsel__input" value={course} onChange={(e) => { setCourse(e.target.value as KlibSubject | ""); setModule(""); }} data-testid="dual-filter-course">
                    <option value="">All courses</option>
                    {SUBJECT_META.filter((m) => pool.some((e) => e.subject === m.id)).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                </label>
              )}
              <label className="dsel__field">Module
                <select className="dsel__input" value={module} onChange={(e) => setModule(e.target.value)} data-testid="dual-filter-module">
                  <option value="">All modules</option>
                  {modules.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label className="dsel__field">Difficulty
                <select className="dsel__input" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty | "")} data-testid="dual-filter-difficulty">
                  <option value="">Any difficulty</option>
                  {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
              <label className="dsel__field">Format
                <select className="dsel__input" value={format} onChange={(e) => setFormat(e.target.value as FormatFilter)} data-testid="dual-filter-format">
                  <option value="">Any format</option>
                  {FORMAT_FILTERS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </label>
            </div>

            <div className="dsel__bar">
              <p className="dsel__status" role="status" aria-live="polite" data-testid="dual-visible-count">
                {visible.length ? `${plural(visible.length, "topic")} shown, ${notSelected(visible)} not selected yet` : "No topic matches these filters"}
              </p>
              <Button className="dsel-44" variant="secondary" disabled={!notSelected(visible)} onClick={() => report(selectEntries(visible), "shown")} data-testid="dual-select-all">
                Select all {visible.length} shown
              </Button>
              {filtersOn && <Button className="dsel-44" variant="ghost" onClick={() => { setQ(""); setCourse(""); setModule(""); setDifficulty(""); setFormat(""); }}>Clear filters</Button>}
            </div>
            <p className="dsel__msg" role="status" aria-live="polite" data-testid="dual-select-msg">{msg}</p>

            {visible.length > 0 && (
              <>
                <ul className="dsel__rows" aria-label="Topics you can export">
                  {visible.slice(0, shown).map((e) => (
                    <li key={e.id}>
                      <label className="dsel__check" data-dual-pick={e.id}>
                        <input type="checkbox" checked={selected.has(e.id)} onChange={(ev) => toggleSelected(e, ev.target.checked)} />
                        <span className="min-w-0">
                          <span className="dsel__title">{e.title}</span>
                          <span className="dsel__sub"><span>{label(e.subject)} / {e.category}{e.difficulty ? ` · ${e.difficulty}` : ""}</span><FormatBadges id={e.id} /></span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                {visible.length > shown && <Button className="dsel-44 mt-3" variant="secondary" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, visible.length - shown)} more</Button>}

                <div className="dsel__chips" role="group" aria-label="Select the shown topics at one difficulty">
                  {DIFFICULTIES.map((d) => {
                    const at = atDifficulty(visible, d);
                    return at.length ? (
                      <Button key={d} className="dsel-44" size="sm" variant="ghost" disabled={!notSelected(at)} onClick={() => report(selectEntries(at), `at ${d} level`)} data-testid={`dual-select-level-${d}`}>
                        Select {at.length} {d}
                      </Button>
                    ) : null;
                  })}
                </div>

                <div className="dsel__groups" aria-labelledby={`${uid}-groups`}>
                  <p id={`${uid}-groups`} className="mt-3 text-sm font-semibold text-ink">Select by course or module (from the topics shown)</p>
                  {groups.map((g) => (
                    <details key={g.course} open={groups.length === 1} data-course={g.course}>
                      <summary>{label(g.course)} <span className="dsel__n" style={{ marginLeft: "0.5rem" }}>({g.entries.length})</span></summary>
                      <div className="dsel__grow dsel__grow--course">
                        <span>Whole course: {label(g.course)}</span>
                        <Button className="dsel-44" size="sm" variant="secondary" disabled={!notSelected(g.entries)} onClick={() => report(selectEntries(inCourse(visible, g.course)), `from ${label(g.course)}`)} data-testid={`dual-select-course-${g.course}`}>
                          Select {g.entries.length}
                        </Button>
                      </div>
                      {g.modules.map((m) => (
                        <div key={m.module} className="dsel__grow">
                          <span className="min-w-0">{m.module} <span className="dsel__n text-ink-muted">({m.entries.length})</span></span>
                          <Button className="dsel-44" size="sm" variant="ghost" disabled={!notSelected(m.entries)} aria-label={`Select ${m.entries.length} shown topics in ${label(g.course)} / ${m.module}`}
                            onClick={() => report(selectEntries(inModule(visible, g.course, m.module)), `from ${label(g.course)} / ${m.module}`)} data-module={m.module}>
                            Select
                          </Button>
                        </div>
                      ))}
                    </details>
                  ))}
                </div>
              </>
            )}

            <Tray list={list} onExport={() => dialog.open({ items: [], title: "My study export", dual: { items: list } })} />
            {dialog.node}
          </>
        )}
      </div>
    </SectionShell>
  );
}

export default DualSelectPanel;
