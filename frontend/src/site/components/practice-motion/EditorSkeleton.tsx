import { Skeleton } from "../ui";

/**
 * Placeholder for the SQL editor card until PracticePanel mounts. It has the SAME outer box as the real panel (border, a
 * toolbar row, then the body with the panel's own fill-mode height), so nothing below it moves when the editor arrives:
 * that move was the layout shift measured on the mobile question page (CLS 0.154 before this change). The toolbar row
 * reserves two lines below 640 px, where the real toolbar wraps its buttons.
 */
export function EditorSkeleton() {
  return (
    <div aria-hidden data-testid="editor-skeleton" className="flex flex-col overflow-hidden rounded-card border border-surface-border bg-surface-raised shadow-panel lg:min-h-full lg:shrink-0">
      <div className="min-h-[var(--pm-toolbar-h,48px)] shrink-0 border-b border-surface-border" />
      <Skeleton className="h-[680px] rounded-none lg:h-[80vh] lg:min-h-[560px]" />
    </div>
  );
}
