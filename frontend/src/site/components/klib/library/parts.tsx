/**
 * Knowledge Library hub and subject UI parts (Agent B). Forged-ledger vocabulary only: ruled rows, mono keys, glyph + word
 * for every state (never colour alone). Mount slots for other agents' components are resolved with eager `import.meta.glob`
 * inside this lazy chunk, so a missing file simply renders the fallback (see docs/kl-audit/B_STAGE2_NOTES.md, "Mount slots").
 */
import type { ComponentType, ReactNode } from "react";
import { Link } from "react-router-dom";
import { HeatGlyph } from "../../ledger";
import type { ConceptNote, Difficulty, KlibSubject, LibraryEntry, LibraryKind } from "../../../lib/klib/types";
import { LIBRARY_KINDS } from "../../../lib/klib/types";
import type { EntryLite, EntryRef, TopicCoverage } from "../../../lib/klib/indexTypes";
import type { EntryState } from "../../../lib/klib/progress";
import { FormatActions, FormatBadges } from "../../dual/select/FormatBadges";
import css from "./library.css?inline";

/**
 * The library's own CSS, rendered as a <style> element by the lazy page (SSR and client alike). dangerouslySetInnerHTML, not a
 * text child: React escapes text children (`>` becomes `&gt;`), which inside <style> breaks child selectors and hydration (#418).
 */
export function LibraryStyle() {
  return <style data-klib-style="" dangerouslySetInnerHTML={{ __html: css }} />;
}

// ── Mount slots ─────────────────────────────────────────────────────────
type SearchProps = { loadEntries: () => Promise<LibraryEntry[]>; subject?: KlibSubject };
type ExportProps = { scope: "hub" | "subject" | "note"; subject?: KlibSubject; noteId?: string };
type NoteViewProps = { note: ConceptNote; related?: { id: string; title: string; href: string; kind: string }[] };
const firstExport = <P,>(mods: Record<string, Record<string, unknown>>, name: string): ComponentType<P> | null =>
  (Object.values(mods)[0]?.[name] as ComponentType<P> | undefined) ?? null;

/** E's search (components/klib/search/LibrarySearch.tsx, named export `LibrarySearch`). */
export const LibrarySearchImpl = firstExport<SearchProps>(import.meta.glob("../search/LibrarySearch.tsx", { eager: true }), "LibrarySearch");
/** F's export tray (components/klib/export/LibraryExportSlot.tsx, named export `LibraryExportSlot`). */
export const ExportSlotImpl = firstExport<ExportProps>(import.meta.glob("../export/LibraryExportSlot.tsx", { eager: true }), "LibraryExportSlot");
/** D's renderer (components/klib/sheet/ConceptNoteView.tsx, named export `ConceptNoteView`). */
export const ConceptNoteViewImpl = firstExport<NoteViewProps>(import.meta.glob("../sheet/ConceptNoteView.tsx", { eager: true }), "ConceptNoteView");

/**
 * Search slot. Until E's component exists: a plain GET form to the hub (works before hydration and without JavaScript).
 * On the hub, `value`/`onChange` make it drive the browse filter in place.
 */
export function SearchSlot({ loadEntries, subject, value, onChange }: SearchProps & { value?: string; onChange?: (q: string) => void }) {
  if (LibrarySearchImpl) return <LibrarySearchImpl loadEntries={loadEntries} subject={subject} />;
  return (
    <form method="get" action="/knowledge-library" role="search" data-testid="klib-search" onSubmit={onChange ? (e) => e.preventDefault() : undefined}>
      <label className="block">
        <span className="ln-field mb-1">Search the library</span>
        {subject && <input type="hidden" name="subject" value={subject} />}
        <input type="search" name="q" className="ln-input min-h-[44px]" placeholder="A concept, keyword or tool: window functions, idempotency, docker"
          {...(onChange ? { value: value ?? "", onChange: (e: { target: { value: string } }) => onChange(e.target.value) } : {})} />
      </label>
    </form>
  );
}

export function ExportSlot(props: ExportProps) {
  return ExportSlotImpl ? <div data-testid="klib-export-slot"><ExportSlotImpl {...props} /></div> : null;
}

// ── Labels and marks ────────────────────────────────────────────────────
export const KIND_LABEL = Object.fromEntries(LIBRARY_KINDS.map((k) => [k.id, k.label])) as Record<LibraryKind, string>;
export const KIND_BLURB = Object.fromEntries(LIBRARY_KINDS.map((k) => [k.id, k.blurb])) as Record<LibraryKind, string>;

const SOURCE_LABEL: Record<string, string> = {
  klib: "Library concept note", note: "Theory note", guide: "Concept guide", lesson: "SQL course lesson", day: "Daily lesson",
  pattern: "SQL pattern", map: "Mind map", vn: "Visual Note", shortcut: "Shortcuts", cheatsheet: "Cheat sheet",
  dataset: "Lab dataset", tool: "Interactive tool",
};
export const sourceLabel = (id: string) => SOURCE_LABEL[id.slice(0, id.indexOf(":"))] ?? "Page";

const DIFF_LEVEL: Record<Difficulty, number> = { Beginner: 1, Intermediate: 2, Advanced: 3 };
export function DifficultyMark({ level, className = "" }: { level?: Difficulty; className?: string }) {
  if (!level) return null;
  return <HeatGlyph className={className} level={DIFF_LEVEL[level]} max={3} label={level} showLabel />;
}

const STATE_TEXT: Record<Exclude<EntryState, null>, string> = { read: "Read", done: "Completed" };
/** Shown only where a reliable store exists (progressKey) and only after mount. */
export function StateMark({ state }: { state: EntryState }) {
  if (!state) return null;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs text-ink-muted">
      <span aria-hidden="true" className="text-ink">●</span>{STATE_TEXT[state]}
    </span>
  );
}

const mins = (m?: number) => (m ? `${m} min` : null);

/** One entry as a ruled row: category and level in the key column, title and summary, then source and state. */
export function EntryRow({ e, state }: { e: EntryLite; state?: EntryState }) {
  const meta = [sourceLabel(e.id), mins(e.estMinutes)].filter(Boolean).join(" · ");
  return (
    <li className="ln-row ln-topic" data-entry={e.id}>
      <Link to={e.href}>
        <span className="min-w-0">
          <span className="ln-key block">{e.category}</span>
          <DifficultyMark level={e.difficulty} className="mt-1" />
        </span>
        <span className="min-w-0">
          <span className="ln-row__title block">{e.title}</span>
          <span className="ln-row__sub mt-0.5 line-clamp-2 block">{e.summary}</span>
        </span>
        <span className="flex items-baseline justify-between gap-3 md:flex-col md:items-end md:gap-1">
          <span className="ln-row__meta">{meta}</span>
          <FormatBadges id={e.id} />
          <StateMark state={state ?? null} />
        </span>
      </Link>
      <FormatActions id={e.id} title={e.title} />
    </li>
  );
}

/** Three-part coverage bar with a text equivalent (solid = concept note, hatched = existing theory, empty = not yet covered). */
export function CoverageBar({ klib, existing, total, label }: { klib: number; existing: number; total: number; label: string }) {
  const pct = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  const text = `${label}: ${klib} of ${total} topics have a library concept note, ${existing} more are covered by existing theory, ${total - klib - existing} are not covered yet.`;
  return (
    <span role="img" aria-label={text} title={text} className="kl-cov">
      <span data-seg="klib" style={{ width: pct(klib) }} />
      <span data-seg="existing" style={{ width: pct(existing) }} />
    </span>
  );
}

export function CoverageLegend({ klib, existing, missing }: { klib: number; existing: number; missing: number }) {
  return (
    <p className="kl-legend">
      <span><span className="kl-swatch" data-seg="klib" aria-hidden="true" />{klib} with a concept note</span>
      <span><span className="kl-swatch" data-seg="existing" aria-hidden="true" />{existing} covered by existing theory</span>
      <span><span className="kl-swatch" aria-hidden="true" />{missing} not yet covered</span>
    </p>
  );
}

const TOPIC_GLYPH = { klib: "●", existing: "◐", missing: "○" } as const;

/** The target-topic map of a subject. Coverage comes from real entries that list the topic; nothing is claimed from a heading. */
export function TopicMap({ topics, titleOf }: { topics: TopicCoverage[]; titleOf: (id: string) => EntryRef | undefined }) {
  return (
    <ol className="kl-topics" aria-label="Target topics and their coverage">
      {topics.map((t) => {
        const state = t.klib.length ? "klib" : t.existing.length ? "existing" : "missing";
        const first = titleOf(t.klib[0] ?? t.existing[0] ?? "");
        const more = t.klib.length + t.existing.length - 1;
        return (
          <li key={t.id} className="kl-topic" data-state={state} data-topic={t.id}>
            <span className="kl-topic__n">{String(t.order).padStart(2, "0")}</span>
            <span className="min-w-0">
              <span className="kl-topic__title block">{t.title}</span>
              <span className="kl-topic__state">
                <span aria-hidden="true">{TOPIC_GLYPH[state]}</span>
                {state === "missing" ? <span>Not yet covered</span> : (
                  <span className="min-w-0">
                    {state === "klib" ? "Concept note: " : "Existing theory: "}
                    {first ? <Link to={first.href}>{first.title}</Link> : null}
                    {more > 0 && <span className="text-ink-faint"> +{more} more</span>}
                  </span>
                )}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A small linked list of entries (recent, suggested, related). */
export function RefList({ items, empty, label }: { items: { key: string; title: string; href: string; note?: ReactNode }[]; empty?: ReactNode; label: string }) {
  if (!items.length) return empty ? <p className="text-sm text-ink-muted">{empty}</p> : null;
  return (
    <ul className="ln-rows" aria-label={label}>
      {items.map((it) => (
        <li key={it.key} className="ln-row kl-ref">
          <Link to={it.href}>
            <span className="ln-row__title">{it.title}</span>
            {it.note && <span className="ln-row__meta whitespace-nowrap">{it.note}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
