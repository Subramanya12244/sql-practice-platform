/**
 * Knowledge Library export slot (Agent F, stage 2). Mounted by B's pages (components/klib/library/parts.tsx ExportSlot):
 *   scope "note"    → Download PDF, Add to pack (+ its deeper reading), open the pack.
 *   scope "subject" → subject study pack (concept notes + optional existing Visual Notes groups) and a per-note pack checklist.
 *   scope "hub"     → the pack tray (list, remove, clear, review) and one-click subject packs.
 * Server render and the first client render show no pack state (useSyncExternalStore server snapshot = empty), so hydration
 * matches. The dialog and every PDF module load on demand (dynamic import in an event handler; no React.lazy/Suspense).
 */
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Link } from "react-router-dom";
import { Check, Download, Loader2, Package, Plus, X } from "lucide-react";
import { usePage } from "../../../SiteApp";
import { Button } from "../../ui";
import { SectionShell } from "../../learn/SectionShell";
import {
  VN_GROUP_LABEL, addToPack, classifyEntry, clearPack, isAbortError, isConceptEntry, removeFromPack, subjectPackItems, toPackItem, togglePack,
  usePack, vnGroupOf, type PackItem, type VnGroup,
} from "../../../lib/klib/export";
import type { KlibSubject } from "../../../lib/klib/types";
import type { ExportDialogProps } from "./ExportDialog";
import css from "./export.css?inline";

export interface LibraryExportSlotProps { scope: "hub" | "subject" | "note"; subject?: KlibSubject; noteId?: string }

export function ExportStyle() {
  return <style data-klib-export-style="" dangerouslySetInnerHTML={{ __html: css }} />;
}

type DialogRequest = Omit<ExportDialogProps, "onClose">;

/** Opens the export dialog (module loaded on first use). */
function useExportDialog() {
  const [Dialog, setDialog] = useState<ComponentType<ExportDialogProps> | null>(null);
  const [req, setReq] = useState<DialogRequest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const open = (r: DialogRequest) => {
    setLoadError(null);
    if (Dialog) { setReq(r); return; }
    import("./ExportDialog").then((m) => { setDialog(() => m.default); setReq(r); })
      .catch((e: Error) => setLoadError(`The export tools could not be loaded: ${e.message}. Check your connection and try again.`));
  };
  const node = (
    <>
      {Dialog && req && <Dialog {...req} onClose={() => setReq(null)} />}
      {loadError && <p role="alert" className="klx-status" data-tone="error">{loadError}</p>}
    </>
  );
  return { open, node };
}

export function LibraryExportSlot(props: LibraryExportSlotProps) {
  return (
    <>
      <ExportStyle />
      {props.scope === "note" ? <NoteTools {...props} /> : props.scope === "subject" ? <SubjectPanel {...props} /> : <HubPanel />}
    </>
  );
}

// ── Note page ────────────────────────────────────────────────────────────
type SingleState = { phase: "idle" } | { phase: "running"; label: string } | { phase: "done"; text: string } | { phase: "error"; text: string } | { phase: "cancelled" };

function NoteTools({ noteId }: LibraryExportSlotProps) {
  const { data } = usePage();
  const n = data.klibNote;
  const refs = data.klibRefs ?? {};
  const pack = usePack();
  const dialog = useExportDialog();
  const [st, setSt] = useState<SingleState>({ phase: "idle" });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  if (!n) return null;
  const id = noteId ?? `klib:${n.id}`;
  const self: PackItem = { id, title: n.title, href: `/knowledge-library/${n.subject}/${n.id}`, subject: n.subject, kind: "concept" };
  const inPack = pack.some((p) => p.id === id);
  const deeper: PackItem[] = n.deeperReading.map((d) => ({ id: d.entryId, title: d.label, href: refs[d.entryId]?.href ?? d.href, ...(refs[d.entryId] ? { subject: refs[d.entryId].subject, kind: refs[d.entryId].kind } : {}) }));
  const deeperPdf = deeper.filter((d) => classifyEntry(d.id).ok).length;
  const deeperMissing = deeper.filter((d) => !pack.some((p) => p.id === d.id));

  async function download() {
    const ac = new AbortController();
    abort.current = ac;
    setSt({ phase: "running", label: "Starting" });
    try {
      const lib = await import("../../../lib/klib/export");
      const r = await lib.renderConceptPdf(n!.id, (label) => setSt({ phase: "running", label }), ac.signal);
      await lib.saveFile(r.blob, r.filename);
      setSt({ phase: "done", text: `Saved ${r.filename}: ${r.pages} page${r.pages === 1 ? "" : "s"}, ${Math.max(1, Math.round(r.blob.size / 1024))} KB.` });
    } catch (e) {
      if (isAbortError(e)) setSt({ phase: "cancelled" });
      else setSt({ phase: "error", text: (e as Error)?.message || "The PDF could not be built." });
    } finally {
      abort.current = null;
    }
  }

  return (
    <div className="klx-tools" data-testid="klx-note-tools">
      <Button size="sm" onClick={download} disabled={st.phase === "running"} data-testid="klx-download-note">
        {st.phase === "running" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}Download PDF
      </Button>
      <Button size="sm" variant="secondary" aria-pressed={inPack} onClick={() => togglePack(self)} data-testid="klx-add-note">
        {inPack ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}{inPack ? <>In <span className="klx-long">study </span>pack</> : <>Add to <span className="klx-long">study </span>pack</>}
      </Button>
      {deeper.length > 0 && deeperMissing.length > 0 && (
        <Button size="sm" variant="ghost" onClick={() => addToPack([self, ...deeper])} data-testid="klx-add-deeper"
          title={`${deeperPdf} of ${deeper.length} deeper-reading items have a PDF version; the others are listed as excluded when you export.`}>
          <Plus className="h-4 w-4" aria-hidden /><span className="klx-long">Add with deeper reading</span><span className="klx-short">Add deeper reading</span> ({deeper.length})
        </Button>
      )}
      {pack.length > 0 && (
        <Button size="sm" variant="ghost" onClick={() => dialog.open({ items: pack, title: "My study pack", fromPack: true })} data-testid="klx-open-pack">
          <Package className="h-4 w-4" aria-hidden />Study pack <span className="klx-n">({pack.length})</span>
        </Button>
      )}
      <div className="klx-status" role="status" aria-live="polite" data-tone={st.phase === "error" ? "error" : undefined} data-testid="klx-note-status">
        {st.phase === "running" && <><span>{st.label}…</span><Button size="sm" variant="ghost" onClick={() => abort.current?.abort()} data-testid="klx-cancel-note">Cancel</Button></>}
        {st.phase === "done" && <span>{st.text}</span>}
        {st.phase === "cancelled" && <span>Cancelled. Nothing was saved.</span>}
        {st.phase === "error" && <><span>{st.text}</span><Button size="sm" variant="ghost" onClick={download}>Try again</Button></>}
      </div>
      {dialog.node}
    </div>
  );
}

// ── Pack tray (hub and subject) ──────────────────────────────────────────
function PackTray({ onReview }: { onReview: (items: PackItem[]) => void }) {
  const pack = usePack();
  if (!pack.length) {
    return <p className="text-sm text-ink-muted" data-testid="klx-pack-empty">Your study pack is empty. Tick notes below, or use “Add to study pack” on any concept note. The pack stays on this device.</p>;
  }
  return (
    <div data-testid="klx-pack">
      <ul className="klx-rows" aria-label="Notes in your study pack">
        {pack.map((p) => {
          const c = classifyEntry(p.id, p.href);
          return (
            <li key={p.id} className="klx-row" data-pack-item={p.id}>
              <span className="klx-row__title"><Link to={p.href}>{p.title}</Link><span className="klx-row__sub">{c.label}{c.ok ? "" : " · no PDF version, will be listed as excluded"}</span></span>
              <span className="klx-row__end">
                <button type="button" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-muted hover:text-ink" aria-label={`Remove ${p.title} from the study pack`} onClick={() => removeFromPack([p.id])}><X className="h-4 w-4" aria-hidden /></button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="klx-actions">
        <Button onClick={() => onReview(pack)} data-testid="klx-review-pack"><Package className="h-4 w-4" aria-hidden />Review and download ({pack.length})</Button>
        <Button variant="ghost" onClick={clearPack} data-testid="klx-clear-pack">Clear pack</Button>
      </div>
    </div>
  );
}

// ── Subject page ─────────────────────────────────────────────────────────
function SubjectPanel({ subject }: LibraryExportSlotProps) {
  const { data } = usePage();
  const p = data.klibSubject;
  const pack = usePack();
  const dialog = useExportDialog();
  const [groups, setGroups] = useState<VnGroup[]>([]);
  if (!p || (subject && p.subject !== subject)) return null;
  const concepts = p.entries.filter(isConceptEntry);
  const count = (g: VnGroup) => p.entries.filter((e) => vnGroupOf(e) === g).length;
  const available = (["overview", "dataset", "problem"] as VnGroup[]).filter((g) => count(g) > 0);
  const items = subjectPackItems(p.entries, groups);
  const pickable = [...concepts, ...p.entries.filter((e) => vnGroupOf(e) === "overview")];
  const toggleGroup = (g: VnGroup, on: boolean) => setGroups((gs) => (on ? [...gs, g] : gs.filter((x) => x !== g)));
  if (!concepts.length && !available.length) return null;

  return (
    <SectionShell id="klib-export-heading" title="Download and study packs" eyebrow={{ table: p.subject, column: "pdf", type: "export" }}
      note="PDFs keep the diagrams (vector), code, output tables and page numbers. Everything is built in your browser; nothing is uploaded.">
      <div className="klx-sub" style={{ marginTop: 0 }} data-testid="klx-subject-pack">
        <h3>{p.label} study pack</h3>
        <p className="text-sm text-ink">Every published concept note of {p.label} (<span className="klx-n">{concepts.length}</span>){available.length ? ", plus the existing Visual Notes you tick:" : "."}</p>
        {available.length > 0 && (
          <fieldset className="klx-opts mt-1">
            <legend className="klx-sr">Existing Visual Notes to include</legend>
            {available.map((g) => (
              <label key={g}><input type="checkbox" checked={groups.includes(g)} onChange={(e) => toggleGroup(g, e.target.checked)} data-group={g} />
                {VN_GROUP_LABEL[g]} <span className="klx-n">({count(g)})</span></label>
            ))}
          </fieldset>
        )}
        {groups.includes("problem") && <p className="text-xs text-ink-muted">Problem notes leave out reference solutions unless you tick “Include SQL reference solutions” in the next step; Python solutions are never included in packs.</p>}
        <div className="klx-actions">
          <Button onClick={() => dialog.open({ items, title: `${p.label} study pack`, subtitle: "Knowledge Library subject pack" })} disabled={!items.length} data-testid="klx-subject-review">
            <Download className="h-4 w-4" aria-hidden />Review and download ({items.length})
          </Button>
          <Button variant="secondary" onClick={() => addToPack(items)} disabled={!items.length} data-testid="klx-subject-add">
            <Plus className="h-4 w-4" aria-hidden />Add all to my pack
          </Button>
        </div>
      </div>

      {pickable.length > 0 && (
        <div className="klx-sub">
          <h3>Pick notes for your pack</h3>
          <ul className="klx-grid" aria-label={`${p.label} notes you can add to your study pack`}>
            {pickable.map((e) => {
              const on = pack.some((x) => x.id === e.id);
              return (
                <li key={e.id}>
                  <label className="klx-check" data-pick={e.id}>
                    <input type="checkbox" checked={on} onChange={(ev) => togglePack(toPackItem(e), ev.target.checked)} />
                    <span className="klx-row__title">{e.title}<span className="klx-row__sub">{classifyEntry(e.id).label}{e.difficulty ? ` · ${e.difficulty}` : ""}</span></span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="klx-sub">
        <h3>Your study pack</h3>
        <PackTray onReview={(its) => dialog.open({ items: its, title: "My study pack", fromPack: true })} />
      </div>
      {dialog.node}
    </SectionShell>
  );
}

// ── Hub ──────────────────────────────────────────────────────────────────
function HubPanel() {
  const { data } = usePage();
  const s = data.klibSummary;
  const dialog = useExportDialog();
  if (!s) return null;
  const bySubject = s.subjects.map((x) => ({ ...x, notes: s.concepts.filter((c) => c.subject === x.id) })).filter((x) => x.notes.length);
  const itemsOf = (notes: typeof s.concepts): PackItem[] => notes.map((c) => ({ id: c.id, title: c.title, href: c.href, subject: c.subject, kind: "concept" }));

  return (
    <SectionShell id="klib-export-heading" title="Study packs" eyebrow={{ table: "library", column: "pdf", type: "export" }}
      note="Download concept notes as PDFs: a whole subject, or the notes you collect in your pack. Diagrams stay vector; nothing is uploaded.">
      <div data-testid="klx-hub">
        <PackTray onReview={(its) => dialog.open({ items: its, title: "My study pack", fromPack: true })} />
        <div className="klx-sub">
          <h3>Whole-subject packs</h3>
          <ul className="klx-rows" aria-label="Subject packs">
            {bySubject.map((x) => (
              <li key={x.id} className="klx-row" data-subject-pack={x.id}>
                <span className="klx-row__title">{x.label}<span className="klx-row__sub">{x.notes.length} concept note{x.notes.length === 1 ? "" : "s"} · more options on the <Link to={`/knowledge-library/${x.id}#klib-export`} className="underline underline-offset-2">subject page</Link></span></span>
                <span className="klx-row__end">
                  <Button size="sm" variant="secondary" onClick={() => addToPack(itemsOf(x.notes))} aria-label={`Add all ${x.label} concept notes to my pack`}><Plus className="h-4 w-4" aria-hidden />Add</Button>
                  <Button size="sm" onClick={() => dialog.open({ items: itemsOf(x.notes), title: `${x.label} study pack`, subtitle: "Knowledge Library subject pack" })} aria-label={`Download the ${x.label} study pack`}><Download className="h-4 w-4" aria-hidden />Download</Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {dialog.node}
    </SectionShell>
  );
}
