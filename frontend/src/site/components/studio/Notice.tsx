import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

export type NoticeTone = "info" | "success" | "warn" | "danger";
const TONE: Record<NoticeTone, { box: string; icon: typeof Info; text: string }> = {
  info: { box: "border-info/30 bg-info-dim", icon: Info, text: "text-info" },
  success: { box: "border-success/30 bg-success-dim", icon: CheckCircle2, text: "text-success" },
  warn: { box: "border-warn/30 bg-warn-dim", icon: AlertTriangle, text: "text-warn" },
  danger: { box: "border-danger/30 bg-danger-dim", icon: XCircle, text: "text-danger" },
};

export interface NoticeProps {
  tone?: NoticeTone;
  title?: string;
  children?: ReactNode;
  /** danger and warn default to role="alert"; info and success to role="status". */
  role?: "alert" | "status";
  className?: string;
}

/** Inline message with an icon and a text title, never colour alone. Used for contrast warnings and persistence notes. */
export function Notice({ tone = "info", title, children, role, className = "" }: NoticeProps) {
  const t = TONE[tone];
  const Icon = t.icon;
  return (
    <div role={role ?? (tone === "danger" || tone === "warn" ? "alert" : "status")} className={`flex items-start gap-2.5 rounded-control border px-3 py-2.5 text-sm ${t.box} ${className}`}>
      <Icon aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${t.text}`} />
      <div className="min-w-0 text-ink">
        {title && <p className={`font-semibold ${t.text}`}>{title}</p>}
        {children && <div className={title ? "mt-0.5 text-ink-muted" : ""}>{children}</div>}
      </div>
    </div>
  );
}
