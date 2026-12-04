import type { ReactNode } from "react";
import { Container } from "../ui";

export interface StudioPageProps {
  /** Page h1. */
  title: string;
  /** Small label above the title, e.g. "Settings". */
  eyebrow?: string;
  /** One or two sentences under the title. */
  description?: ReactNode;
  /** Buttons at the right of the header (Reset all, Save). Wrap on narrow screens. */
  actions?: ReactNode;
  /** Optional full-width strip between the header and the two columns (warnings, status). */
  banner?: ReactNode;
  /** Left column on desktop, first block on mobile: ControlGroups. */
  controls: ReactNode;
  /** Right column on desktop (sticky), second block on mobile: the live preview. */
  preview: ReactNode;
  /** Accessible names of the two regions. */
  controlsLabel?: string;
  previewLabel?: string;
  /** Keep the preview in view while the controls scroll (desktop, tall viewports only). Default true. */
  previewSticky?: boolean;
  "data-testid"?: string;
}

/**
 * Shared chrome of the Theme Studio and Motion Studio: header, then controls | live preview.
 * Below the `lg` breakpoint (1024px) the two blocks stack, controls first.
 * The page uses the theme tokens only; it renders the same in every theme.
 */
export function StudioPage({ title, eyebrow, description, actions, banner, controls, preview, controlsLabel = "Controls", previewLabel = "Live preview", previewSticky = true, "data-testid": testId }: StudioPageProps) {
  return (
    <Container wide className="pb-16" >
      <div data-testid={testId} className="mx-auto w-full max-w-[1280px]">
        <header className="flex flex-col gap-4 border-b border-surface-border pb-6 pt-10 sm:pt-12 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 max-w-2xl">
            {eyebrow && <p className="mb-2 text-label uppercase text-ink-muted">{eyebrow}</p>}
            <h1 className="text-h1 text-ink">{title}</h1>
            {description && <div className="mt-3 text-base leading-relaxed text-ink-muted">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 md:justify-end">{actions}</div>}
        </header>
        {banner && <div className="pt-5">{banner}</div>}
        <div className="grid grid-cols-1 gap-8 pt-8 lg:grid-cols-[minmax(320px,26rem)_minmax(0,1fr)] lg:gap-10">
          <section aria-label={controlsLabel} className="min-w-0 space-y-8">{controls}</section>
          <section aria-label={previewLabel} className={`min-w-0 ${previewSticky ? "lg:sticky lg:top-[var(--studio-sticky-top,5rem)] lg:self-start" : ""}`}>{preview}</section>
        </div>
      </div>
    </Container>
  );
}
