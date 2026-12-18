/**
 * Dual-format library pages (Agent B): /handwritten/:type/:ref (the handwritten sheet) and /handwritten/:type/:ref/both
 * (Study both). One lazy chunk (routes.tsx lazyRoute). Page data comes from the route loader (lib/dual/registry): the note,
 * its printed source (title, page, library subject) and, on /both, the printed text (G's loadPrinted).
 * Only published notes are prerendered and served; a preview build (VITE_DF_DUAL_PREVIEW=1, local QA only) also serves
 * draft and review notes, under a visible "not yet published" banner and noindex.
 * Mount slots (G): FormatSwitcher in the top bar, StudyBoth on /both (components/dual/sheet/slots.tsx). No React.lazy here.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { usePage } from "../SiteApp";
import { Breadcrumbs, Container } from "../components/ui";
import { Seo, breadcrumbs } from "../lib/seo";
import { subjectMeta } from "../lib/klib/subjects";
import type { HandwrittenNote } from "../lib/dual/types";
import { bothHref, handwrittenHref } from "../lib/dual/hrefs";
import { hwToVisualNote } from "../lib/dual/toVisualNote";
import { HandwrittenSheet } from "../components/dual/sheet/HandwrittenSheet";
import { FormatSwitcherImpl, StudyBothImpl } from "../components/dual/sheet/slots";

const HUB = "/knowledge-library";

/** Per-page PDF: the existing Visual Notes path (pdf worker + downloadNote), loaded on click only. */
function HandwrittenDownload({ note, subject, printed }: { note: HandwrittenNote; subject: ReturnType<typeof subjectMeta>["id"]; printed: { title: string; href: string } }) {
  const [status, setStatus] = useState<{ tone: "busy" | "ok" | "error"; text: string } | null>(null);
  const download = async () => {
    setStatus({ tone: "busy", text: "Building the PDF…" });
    try {
      const [lib, seo] = await Promise.all([import("../lib/vnotes/pdf"), import("../lib/seo")]);
      const vn = hwToVisualNote(note, { subject, printedHref: printed.href, printedTitle: printed.title });
      const r = await lib.downloadNote(vn, { includeSpoilers: true, siteUrl: seo.SITE_URL }, (p) => setStatus({ tone: "busy", text: `${p.label}…` }));
      setStatus({ tone: "ok", text: `PDF downloaded: ${r.pages} page${r.pages === 1 ? "" : "s"}.` });
    } catch (e) {
      setStatus({ tone: "error", text: (e as Error)?.message || "The download failed." });
    }
  };
  return (
    <span>
      <button type="button" className="kl-btn" onClick={download} disabled={status?.tone === "busy"} data-testid="hw-download">
        {status?.tone === "busy" ? "Building PDF…" : "Download handwritten PDF"}
      </button>
      <span className={status ? "hw-dl-status" : "kl-sr"} data-tone={status?.tone} role={status?.tone === "error" ? "alert" : "status"} aria-live="polite">{status?.text ?? ""}</span>
    </span>
  );
}

function PreviewBanner({ status }: { status: HandwrittenNote["status"] }) {
  if (status === "published") return null;
  return (
    <p className="hw-banner" role="note" data-testid="hw-preview-banner">
      <span className="hw-banner-k">{status === "review" ? "Under review" : "Draft"}</span>
      <span>{status === "review" ? "Under review, not yet published." : "Draft, not yet published."} This page exists only in a local preview build.</span>
    </p>
  );
}

function usePageParts(mode: "handwritten" | "both") {
  const { data } = usePage();
  const note = data.dualNote!;
  const src = data.dualSource!;
  const m = subjectMeta(src.subject);
  const path = mode === "both" ? bothHref(note.sourceId) : handwrittenHref(note.sourceId);
  const crumbs = [
    { name: "Home", path: "/" }, { name: "Knowledge Library", path: HUB }, { name: m.label, path: `${HUB}/${src.subject}` },
    { name: src.title, path: src.href.split("#")[0] }, { name: mode === "both" ? "Study both" : "Handwritten notes", path },
  ];
  return { data, note, src, m, path, crumbs };
}

function TopBar({ sourceId, current }: { sourceId: string; current: "handwritten" | "both" }) {
  return (
    <div className="hw-topbar" role="region" aria-labelledby="hw-region">
      <h2 id="hw-region">{current === "both" ? "Study both: printed and handwritten" : "Handwritten notes"}</h2>
      {FormatSwitcherImpl ? <FormatSwitcherImpl sourceId={sourceId} current={current} /> : null}
    </div>
  );
}

export function HandwrittenPage() {
  const { note, src, m, path, crumbs } = usePageParts("handwritten");
  const printed = { title: src.title, href: src.href };
  return (
    <Container>
      <Seo title={`${note.title}: handwritten notes`} description={note.summary} path={path} noindex={note.status !== "published"} jsonLd={[breadcrumbs(crumbs)]} />
      <Breadcrumbs items={[{ label: "Knowledge Library", to: HUB }, { label: m.label, to: `${HUB}/${src.subject}` }, { label: src.title, to: src.href }, { label: "Handwritten notes" }]} />
      <div className="py-6" data-hw-page={note.sourceId}>
        <PreviewBanner status={note.status} />
        <TopBar sourceId={note.sourceId} current="handwritten" />
        <HandwrittenSheet note={note} printed={printed} subjectLabel={m.label} tools={<HandwrittenDownload note={note} subject={src.subject} printed={printed} />} />
      </div>
    </Container>
  );
}

export function HandwrittenBothPage() {
  const { data, note, src, m, path, crumbs } = usePageParts("both");
  const printed = { title: src.title, href: src.href };
  return (
    <Container>
      <Seo title={`${note.title}: printed and handwritten`} description={note.summary} path={path} noindex={note.status !== "published"} jsonLd={[breadcrumbs(crumbs)]} />
      <Breadcrumbs items={[{ label: "Knowledge Library", to: HUB }, { label: m.label, to: `${HUB}/${src.subject}` }, { label: src.title, to: src.href }, { label: "Study both" }]} />
      <div className="py-6" data-hw-both={note.sourceId}>
        <PreviewBanner status={note.status} />
        <TopBar sourceId={note.sourceId} current="both" />
        {StudyBothImpl ? (
          <StudyBothImpl sourceId={note.sourceId} note={note} printed={data.dualPrinted ?? null} />
        ) : (
          // Until G's Study-both view exists: both formats, one after the other, so the page is never empty.
          <>
            <p className="mb-4 text-sm text-ink-muted" data-testid="hw-both-fallback">
              Printed version: <Link to={src.href} className="text-ink underline underline-offset-2 hover:text-accent">{src.title}</Link>
            </p>
            <HandwrittenSheet note={note} printed={printed} subjectLabel={m.label} />
          </>
        )}
      </div>
    </Container>
  );
}
