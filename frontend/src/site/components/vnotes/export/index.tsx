/**
 * Visual Notes download menu (Agent E). Default export, lazy-loaded by the note page:
 *   <NoteDownloadMenu note={note} fullNote={fullNoteOrNull} />
 * "Download PDF" (this note), dataset / topic collection, diagrams as SVG / PNG.
 * The PDF code itself (pdfmake, fonts, worker) loads only when a download starts.
 * Menu-button pattern: button[aria-haspopup=menu] + role=menu, arrow keys / Home / End, Escape returns focus.
 */
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Download, Loader2 } from "lucide-react";
import { buttonClass } from "../../ui";
import { VN_KEYS, type NoteId, type VisualNote } from "../../../lib/vnotes/types";
import { listNoteDiagrams, type NoteDiagram } from "../../../lib/vnotes/pdf/diagramExport";
import { inlinePlain } from "../../../lib/vnotes/inline";

const StudyBookDialog = lazy(() => import("./StudyBook"));

export interface NoteDownloadMenuProps { note: VisualNote; /** Full note incl. client-only solution sections, when available. */ fullNote?: VisualNote | null }

type Status = { kind: "busy" | "ok" | "error"; text: string } | null;
const item = "flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-hover/5 focus:bg-hover/10 focus:outline-none disabled:opacity-50";

function paperPref(): "plain" | "ruled" {
  try { return JSON.parse(localStorage.getItem(VN_KEYS.prefs) ?? "{}")?.paper === "ruled" ? "ruled" : "plain"; } catch { return "plain"; }
}
async function siteUrl(): Promise<string | undefined> {
  try { return (await import("../../../lib/seo")).SITE_URL; } catch { return undefined; }
}

export default function NoteDownloadMenu({ note, fullNote }: NoteDownloadMenuProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [spoilers, setSpoilers] = useState(false);
  const [ruled, setRuled] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const busy = status?.kind === "busy";

  useEffect(() => { setRuled(paperPref() === "ruled"); }, []);
  // Python: the reference solution exists only in the client-built full note.
  const pyRedacted = note.kind === "python" && !fullNote;
  const source = note.kind === "python" && fullNote ? fullNote : note;
  const diagrams = useMemo(() => (open ? listNoteDiagrams(source, spoilers) : []), [open, source, spoilers]);
  const datasetId = note.kind === "dataset" ? note.source.datasetId ?? note.id.slice("dataset:".length) : undefined;
  const topic = (note.kind === "sql" || note.kind === "python") && note.topic ? note.topic : undefined;
  // D-11: offer the dataset collection only when the dataset note links problem notes (all 150 SQL questions use Northwind).
  const relatedProblems = useMemo(() => [...new Set(note.related.map((r) => r.id).filter((id): id is NoteId => !!id && /^(sql|python):/.test(id)))], [note.related]);
  const [book, setBook] = useState<{ ids: NoteId[]; title: string; subtitle: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [])];
  const focusOnOpen = useRef<"first" | "last">("first");
  const openMenu = (focus: "first" | "last" = "first") => { focusOnOpen.current = focus; setOpen(true); };
  // Move focus into the menu once it is mounted.
  useEffect(() => {
    if (!open) return;
    const all = items();
    (focusOnOpen.current === "first" ? all[0] : all[all.length - 1])?.focus();
  }, [open]);
  const close = (refocus = true) => { setOpen(false); if (refocus) button.current?.focus(); };
  const onMenuKey = (e: KeyboardEvent) => {
    const all = items();
    const i = all.indexOf(document.activeElement as HTMLElement);
    const go = (j: number) => { e.preventDefault(); all[(j + all.length) % all.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") setOpen(false);
  };

  async function run(label: string, job: (lib: typeof import("../../../lib/vnotes/pdf")) => Promise<string>) {
    close();
    setStatus({ kind: "busy", text: `${label}…` });
    try {
      const lib = await import("../../../lib/vnotes/pdf");
      setStatus({ kind: "ok", text: await job(lib) });
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error)?.message || "The download failed." });
    }
  }
  const progress = (p: { label: string }) => setStatus({ kind: "busy", text: `${p.label}…` });
  const opts = async () => ({ includeSpoilers: spoilers, paper: ruled ? "ruled" as const : "plain" as const, siteUrl: await siteUrl() });
  const done = (r: { pages: number; notes: number; message?: string }) =>
    `PDF downloaded: ${r.notes} note${r.notes === 1 ? "" : "s"}, ${r.pages} page${r.pages === 1 ? "" : "s"}.${pyRedacted ? " The reference solution is not included." : ""}${r.message ? ` ${r.message}` : ""}`;

  const downloadPdf = () => run("Building the PDF", async (lib) => done(await lib.downloadNote(source, { ...await opts(), redacted: pyRedacted }, progress)));
  // Collections open the study book dialog: progress per note, Cancel, preview, parts past 40 notes, missing notes listed.
  const downloadDataset = () => { close(); setBook({ ids: [note.id, ...relatedProblems], title: `${note.title} + problems`, subtitle: "Dataset collection" }); };
  const downloadTopic = async () => {
    close();
    try {
      const lib = await import("../../../lib/vnotes/pdf");
      setBook({ ids: await lib.topicIds(note), title: `Topic: ${topic}`, subtitle: "Topic collection" });
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error)?.message || "The topic notes could not be listed." });
    }
  };
  const downloadDiagram = (d: NoteDiagram, format: "svg" | "png") => run(`Exporting ${format.toUpperCase()}`, async (lib) => {
    const { diagramBlob } = await import("../../../lib/vnotes/pdf/diagramExport");
    const blob = await diagramBlob(d, format);
    lib.saveBlob(blob, `dataforge-${lib.fileSlug(note.title)}-${lib.fileSlug(d.label).slice(0, 40)}.${format}`);
    lib.recordDownloads([note.id]);
    return `${format.toUpperCase()} downloaded: ${inlinePlain(d.label)}.`;
  });

  return (
    <div ref={root} className="relative inline-block text-left">
      <button
        ref={button} type="button" className={buttonClass("secondary", "sm")}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} disabled={busy}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); openMenu("first"); } else if (e.key === "ArrowUp") { e.preventDefault(); openMenu("last"); } }}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
        Download
      </button>
      {open && (
        <div ref={menu} id={menuId} role="menu" aria-label="Download this note" onKeyDown={onMenuKey}
          className="absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] overflow-auto rounded-card border border-surface-border bg-surface-raised p-1.5 shadow-soft">
          <button role="menuitem" type="button" tabIndex={-1} className={item} onClick={downloadPdf}>Download PDF</button>
          {datasetId && relatedProblems.length > 0 && <button role="menuitem" type="button" tabIndex={-1} className={item} onClick={downloadDataset}>Download dataset collection <span className="text-ink-faint">(with {relatedProblems.length} related problem notes)</span></button>}
          {topic && <button role="menuitem" type="button" tabIndex={-1} className={item} onClick={downloadTopic}>Download topic collection: {topic}</button>}
          <div className="my-1 h-px bg-surface-border" role="separator" />
          {note.kind !== "dataset" && note.kind !== "subject" && (
            <button role="menuitemcheckbox" aria-checked={spoilers} type="button" tabIndex={-1} className={item} onClick={() => setSpoilers((v) => !v)}>
              <span aria-hidden className="inline-block w-4 text-center">{spoilers ? "✓" : ""}</span> Include reference solutions
            </button>
          )}
          {pyRedacted && spoilers && <p className="px-3 pb-1 text-xs text-ink-faint">The Python solution is added only after you reveal or solve it on the exercise page.</p>}
          <button role="menuitemcheckbox" aria-checked={ruled} type="button" tabIndex={-1} className={item} onClick={() => setRuled((v) => !v)}>
            <span aria-hidden className="inline-block w-4 text-center">{ruled ? "✓" : ""}</span> Ruled paper
          </button>
          {diagrams.length > 0 && (
            <div role="group" aria-label="Diagrams">
              <div className="my-1 h-px bg-surface-border" role="separator" />
              <p className="px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ink-faint" aria-hidden>Diagrams</p>
              {diagrams.map((d) => (
                <div key={d.key} className="flex items-center gap-1 px-3 py-1 text-sm">
                  <span className="min-w-0 flex-1 truncate text-ink-muted" title={inlinePlain(d.label)}>{inlinePlain(d.label)}</span>
                  <button role="menuitem" type="button" tabIndex={-1} aria-label={`${inlinePlain(d.label)}: download SVG`} className="px-2 py-1 text-xs font-semibold text-ink hover:bg-hover/10 focus:bg-hover/10 focus:outline-none" onClick={() => downloadDiagram(d, "svg")}>SVG</button>
                  <button role="menuitem" type="button" tabIndex={-1} aria-label={`${inlinePlain(d.label)}: download PNG`} className="px-2 py-1 text-xs font-semibold text-ink hover:bg-hover/10 focus:bg-hover/10 focus:outline-none" onClick={() => downloadDiagram(d, "png")}>PNG</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {book && <Suspense fallback={null}><StudyBookDialog ids={book.ids} title={book.title} subtitle={book.subtitle} onClose={() => { setBook(null); button.current?.focus(); }} /></Suspense>}
      <p className={`${status ? "mt-1 max-w-xs text-xs" : "sr-only"} ${status?.kind === "error" ? "text-danger" : "text-ink-muted"}`} role={status?.kind === "error" ? "alert" : "status"} aria-live="polite">
        {status?.text ?? ""}
      </p>
    </div>
  );
}
