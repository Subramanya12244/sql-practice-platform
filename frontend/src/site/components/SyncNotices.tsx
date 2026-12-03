import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Cloud, CloudOff, Loader2 } from "lucide-react";
import { Button, Container } from "./ui";
import { useAuth } from "../lib/auth";
import { dismissProgressNotice, clearUnsyncedSignOut, useNotices } from "../lib/syncNotices";
import { syncQueue, useSyncStatus, type SyncSnapshot } from "../lib/syncQueue";
import { exportProgress } from "../lib/progress";
import { download } from "../lib/datasets";

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null);

/** Plain-language sync state for the account menu and the Account page. */
export function describeSync(s: SyncSnapshot): { label: string; detail: string; tone: "ok" | "busy" | "bad" } {
  const last = clock(s.lastSync);
  if (s.state === "syncing") return { label: "Syncing", detail: "Saving your progress to your account…", tone: "busy" };
  if (s.state === "failed") {
    return {
      label: "Not syncing",
      detail: `${s.offline ? "You are offline. " : ""}Your changes are kept on this device and will be sent when the connection is back.${last ? ` Last synced ${last}.` : ""}`,
      tone: "bad",
    };
  }
  if (s.state === "synced") return { label: "Synced", detail: last ? `Last synced ${last}.` : "Your progress is saved to your account.", tone: "ok" };
  return { label: "Sync starting", detail: "Connecting to your account…", tone: "busy" };
}

/** Status line with a Retry button when sync is failing. */
export function SyncStatusLine({ className = "" }: { className?: string }) {
  const s = useSyncStatus();
  const d = describeSync(s);
  const Icon = d.tone === "bad" ? CloudOff : d.tone === "busy" ? Loader2 : Cloud;
  const color = d.tone === "bad" ? "text-warn" : d.tone === "busy" ? "text-ink-muted" : "text-success";
  return (
    <div role="group" aria-label="Sync status" className={className}>
      <p role="status" className={`flex items-start gap-2 text-xs ${color}`}>
        <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${d.tone === "busy" ? "animate-spin" : ""}`} aria-hidden />
        <span><strong className="font-semibold">{d.label}.</strong> <span className="text-ink-muted">{d.detail}</span></span>
      </p>
      {s.state === "failed" && (
        <button type="button" onClick={() => void syncQueue.flush()} className="mt-1 ml-5 text-xs font-semibold text-ink underline underline-offset-2">Retry now</button>
      )}
    </div>
  );
}

/** The sync tile on the Account page. */
export function SyncStatusTile() {
  const s = useSyncStatus();
  const d = describeSync(s);
  const Icon = d.tone === "bad" ? CloudOff : Cloud;
  return (
    <dd className={`mt-1 flex items-center justify-center gap-1 text-sm font-semibold ${d.tone === "bad" ? "text-warn" : d.tone === "busy" ? "text-ink-muted" : "text-success"}`}>
      <Icon className="h-4 w-4" aria-hidden /> {d.label}
      {s.state === "failed" && <button type="button" onClick={() => void syncQueue.flush()} className="ml-1 text-xs font-semibold text-ink underline underline-offset-2">Retry</button>}
    </dd>
  );
}

/**
 * Persistent notices: browser storage is not saving, saved progress is protected or was unreadable, and the sign-out stop.
 * Rendered once by the layout.
 */
export function SyncNotices() {
  const n = useNotices();
  return (
    <>
      {(n.storageFailed || n.newerVersion || n.unreadable) && (
        <Container className="pt-4">
          <div className="space-y-2">
            {n.storageFailed && (
              <p role="alert" className="rounded border border-warn/40 bg-warn-dim px-4 py-3 text-sm text-ink">
                <strong>This browser is not saving your progress.</strong> Its storage is full or blocked (private windows often do this), so what you do now is lost when you close the tab. Free some space or leave private mode, and export your progress from Settings to be safe.
              </p>
            )}
            {n.newerVersion && (
              <p role="alert" className="rounded border border-warn/40 bg-warn-dim px-4 py-3 text-sm text-ink">
                <strong>Your saved progress was made by a newer version of DataForge.</strong> To protect it, this browser will not save new progress over it, and a copy was kept. Reload to get the newer version, or sign in to use your account's copy.
              </p>
            )}
            {n.unreadable && (
              <p role="status" className="flex flex-wrap items-center gap-3 rounded border border-warn/40 bg-warn-dim px-4 py-3 text-sm text-ink">
                <span><strong>Your saved progress in this browser could not be read.</strong> The unreadable copy was kept{n.backupKey ? " in this browser" : ""} and you are starting fresh. If you are signed in, your account's copy comes back at the next sync.</span>
                <button type="button" onClick={dismissProgressNotice} className="text-xs font-semibold text-ink underline underline-offset-2">Dismiss</button>
              </p>
            )}
          </div>
        </Container>
      )}
      {n.unsyncedSignOut && <UnsyncedSignOutDialog />}
    </>
  );
}

function UnsyncedSignOutDialog() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const status = useSyncStatus();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector("button")?.focus(); }, []); // the safe choice (backup) gets focus first
  const stay = () => clearUnsyncedSignOut();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") stay(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const last = clock(status.lastSync);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="unsynced-title" aria-describedby="unsynced-desc" className="w-full max-w-md rounded-card border border-surface-border bg-surface-raised p-5 shadow-soft">
        <h2 id="unsynced-title" className="font-display text-lg font-bold text-ink">Your latest progress is not on your account yet</h2>
        <p id="unsynced-desc" className="mt-2 text-sm text-ink-muted">
          We could not reach your account{last ? ` (last synced ${last})` : ""}. Signing out removes this device's copy, so anything not yet saved would be lost. Download a backup first, or stay signed in and try again.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button onClick={() => download("dataforge-progress-backup.json", exportProgress(), "application/json")}>Download backup</Button>
          <Button variant="secondary" onClick={() => void signOut().then((r) => { if (r.signedOut) navigate("/"); })}>Try again</Button>
          <Button variant="ghost" onClick={stay}>Stay signed in</Button>
        </div>
        <button type="button" onClick={() => void signOut({ force: true }).then(() => navigate("/"))} className="mt-4 text-sm text-danger underline">
          Sign out anyway and remove this device's copy
        </button>
      </div>
    </div>
  );
}
