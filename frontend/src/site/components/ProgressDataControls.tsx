import { useRef, useState, type ReactNode } from "react";
import { Button } from "./ui";
import { useAuth } from "../lib/auth";
import { exportProgress, importProgress, inspectImport, resetProgress, type ImportInspection } from "../lib/progress";
import { getActiveSync } from "../lib/progressSync";
import { download } from "../lib/datasets";

/**
 * A reset is a fresh start, so the placement result goes too: otherwise /daily would still skip the days it placed past.
 * Loaded on demand so this page does not pull in the Daily curriculum list.
 */
const forgetPlacement = () => { void import("../lib/placement").then((m) => m.clearPlacement()).catch(() => undefined); };

const panel = "mt-3 w-full rounded border border-surface-border bg-surface p-4 text-sm text-ink";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Import a progress file. The file is checked first and described; nothing changes until the learner picks "Merge"
 * (the default: keeps whatever is further along on either side) or "Replace" (swaps this browser's progress for the file).
 */
export function ImportProgress({ children, variant = "secondary", size, className }: { children: ReactNode; variant?: "secondary" | "ghost"; size?: "sm" | "md"; className?: string }) {
  const { session } = useAuth();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; json: string; info: Extract<ImportInspection, { ok: true }> } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function choose(f: File) {
    setMsg(null);
    setPending(null);
    const json = await f.text();
    const info = inspectImport(json);
    if (!info.ok) return setMsg({ ok: false, text: info.error });
    setPending({ name: f.name, json, info });
  }

  function apply(mode: "merge" | "replace") {
    if (!pending) return;
    const r = importProgress(pending.json, mode);
    setPending(null);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: mode === "merge"
      ? `Merged. You now have ${plural(r.summary.solved, "solved question")} and ${plural(r.summary.activeDays, "active day")} in this browser.`
      : "Replaced. This browser now has the progress from the file." });
  }

  const s = pending?.info.summary;
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => file.current?.click()}>{children}</Button>
      <input ref={file} type="file" accept="application/json" className="hidden" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = ""; // choosing the same file again must work
        if (f) void choose(f);
      }} />
      {pending && s && (
        <div role="group" aria-label="Confirm import" className={panel}>
          <p className="font-semibold">Import {pending.name}?</p>
          <p className="mt-1 text-ink-muted">
            The file has {plural(s.solved, "solved question")}, {plural(s.activeDays, "active day")}, {plural(s.lessons, "completed lesson exercise", "completed lesson exercises")} and {plural(s.dailyDays, "Daily Learning day")}.
          </p>
          <p className="mt-2 text-ink-muted"><strong className="text-ink">Merge</strong> adds what the file has to what is already here and keeps whichever side is further along. Nothing is removed. This is the safe choice for restoring a backup.</p>
          <p className="mt-1 text-ink-muted"><strong className="text-ink">Replace</strong> throws away this browser's current progress and uses only the file.{session ? " You are signed in, so your account keeps its own copy and anything missing from the file comes back at the next sync." : ""}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => apply("merge")}>Merge (recommended)</Button>
            <Button size="sm" variant="secondary" onClick={() => apply("replace")}>Replace everything here</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 w-full text-sm ${msg.ok ? "text-ink-muted" : "text-danger"}`}>{msg.text}</p>}
    </>
  );
}

/**
 * Reset progress. Signed out: clears this browser. Signed in: clears this browser only by default (the account keeps its
 * copy and it comes back at the next sync); deleting the account's progress is a separate, typed confirmation.
 */
export function ResetProgress({ children, className }: { children: ReactNode; className?: string }) {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<"browser" | "account">("browser");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const close = () => { setOpen(false); setScope("browser"); setTyped(""); };

  async function run() {
    setMsg(null);
    if (session && scope === "account") {
      const sync = getActiveSync();
      if (!sync) return setMsg({ ok: false, text: "Your account is not connected right now, so nothing was deleted. Try again in a moment." });
      setBusy(true);
      const r = await sync.wipeAccount();
      setBusy(false);
      if (!r.ok) return setMsg({ ok: false, text: `Your account progress was not deleted (${r.error}). This browser was left as it was.` });
      resetProgress({ keepOwner: true });
      forgetPlacement();
      close();
      return setMsg({ ok: true, text: "Your progress was deleted from your account and from this browser." });
    }
    resetProgress(session ? { keepOwner: true } : undefined);
    forgetPlacement();
    close();
    setMsg({ ok: true, text: session
      ? "This browser was reset. Your account still has its copy; it comes back at the next sync."
      : "Progress in this browser was reset." });
  }

  return (
    <>
      <button type="button" className={className ?? "text-danger underline"} onClick={() => { setOpen((v) => !v); setMsg(null); }} aria-expanded={open}>{children}</button>
      {open && (
        <div role="group" aria-label="Reset progress" className={panel}>
          {!session ? (
            <p>Reset all progress in this browser? This cannot be undone. Export it first if you want a backup.</p>
          ) : (
            <fieldset className="space-y-3">
              <legend className="font-semibold">You are signed in. What should be reset?</legend>
              <label className="flex gap-2">
                <input type="radio" name="reset-scope" checked={scope === "browser"} onChange={() => setScope("browser")} className="mt-1" />
                <span><strong>This browser only (recommended).</strong> <span className="text-ink-muted">Your account keeps everything. This browser starts empty and your account's progress comes back at the next sync.</span></span>
              </label>
              <label className="flex gap-2">
                <input type="radio" name="reset-scope" checked={scope === "account"} onChange={() => setScope("account")} className="mt-1" />
                <span><strong className="text-danger">Delete my account progress too.</strong> <span className="text-ink-muted">Removes your solved questions, lessons, Daily Learning history and notebook from your account. Another device that is still signed in keeps its own copy and may upload it again. This cannot be undone.</span></span>
              </label>
              {scope === "account" && (
                <label className="block">
                  <span className="text-ink-muted">Type DELETE to confirm.</span>
                  <input value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-1 block w-40 rounded border border-surface-border bg-surface px-2 py-1 text-ink focus:border-ink focus:outline-none" autoComplete="off" />
                </label>
              )}
            </fieldset>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => download("dataforge-progress.json", exportProgress(), "application/json")}>Export first</Button>
            <Button size="sm" className="bg-danger text-on-accent hover:brightness-110" disabled={busy || (scope === "account" && typed !== "DELETE")} onClick={() => void run()}>
              {busy ? "Deleting…" : scope === "account" ? "Delete from account and this browser" : session ? "Reset this browser" : "Reset progress"}
            </Button>
            <Button size="sm" variant="ghost" onClick={close}>Cancel</Button>
          </div>
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 w-full text-sm ${msg.ok ? "text-ink-muted" : "text-danger"}`}>{msg.text}</p>}
    </>
  );
}
