import type { SupabaseClient } from "@supabase/supabase-js";
import { GithubError, pushToGitHub, redactGithubToken, type CreatedRepo, type GithubErrorKind } from "./portfolioExport";

/**
 * GitHub access for the portfolio export (V-PROD-2). Only the export page imports this file.
 *
 * Supabase returns the GitHub OAuth token (`session.provider_token`) once, right after the GitHub redirect,
 * and supabase-js keeps it inside the saved sign-in session (localStorage key `sb-<project>-auth-token`)
 * until that session is refreshed or the learner signs out. A refreshed session never carries it: the
 * refresh-token grant returns no provider tokens, and supabase-js replaces the stored session as a whole.
 * So refreshing the session drops the token from this browser without signing the learner out.
 */

/**
 * Drops the GitHub token from the saved session. Returns true when the session no longer holds one.
 * Returns false when the refresh failed (for example offline): the token then stays until the next
 * refresh or sign-out, and the page says so.
 */
export async function forgetGithubToken(sb: SupabaseClient): Promise<boolean> {
  const { data } = await sb.auth.getSession();
  if (!data.session?.provider_token) return true;
  const { data: refreshed, error } = await sb.auth.refreshSession();
  return !error && !refreshed.session?.provider_token;
}

/** Shown (as a confirm) before an old GitHub link is removed to connect again. */
export const RELINK_NOTICE =
  "GitHub is already linked to your account, but its access has ended. To connect again, DataForge first disconnects the old GitHub link. If you then cancel on GitHub, GitHub stays disconnected until you press Connect GitHub again. Continue?";
/** Shown when the old link was removed but connecting again did not finish. */
export const DISCONNECTED_NOTICE =
  "GitHub was disconnected from your DataForge account and connecting again did not finish. Press Connect GitHub to try again.";
/** Session flag: set when the old link is removed, cleared once a token arrives (survives the GitHub redirect). */
export const RELINK_FLAG = "sqlp.gh.relink";

export type ConnectResult =
  | { status: "redirecting"; unlinked: boolean }
  | { status: "connected" }
  | { status: "cancelled" }
  | { status: "error"; unlinked: boolean; message: string };

/**
 * Connects GitHub for the export. Supabase refuses to link a GitHub identity that is already linked to this
 * account (`identity_already_exists`), so a learner whose token was dropped could never get a new one. So:
 * - a session that still holds a GitHub token needs nothing (no unlink);
 * - an account with an old GitHub link but no token must unlink it first: the learner is asked before that
 *   happens, and the page remembers it (RELINK_FLAG) so a cancelled or failed GitHub step is explained;
 * - an account whose only identity is GitHub is never unlinked.
 * linkIdentity redirects to GitHub on success, so "redirecting" is the normal result.
 */
export async function connectGithub(
  sb: SupabaseClient,
  opts: { scopes: string; redirectTo: string; confirm: (message: string) => boolean },
): Promise<ConnectResult> {
  const { data: s } = await sb.auth.getSession();
  if (s.session?.provider_token) return { status: "connected" };
  const ids = await sb.auth.getUserIdentities();
  const identities = !ids.error && ids.data ? ids.data.identities : [];
  const github = identities.find((i) => i.provider === "github");
  const unlink = Boolean(github && identities.length > 1);
  if (unlink) {
    if (!opts.confirm(RELINK_NOTICE)) return { status: "cancelled" };
    const res = await sb.auth.unlinkIdentity(github!);
    if (res.error) return { status: "error", unlinked: false, message: `Could not reset the old GitHub link, so nothing changed: ${res.error.message}` };
    try { sessionStorage.setItem(RELINK_FLAG, "1"); } catch { /* the page then cannot explain a cancelled GitHub step */ }
  }
  const { error } = await sb.auth.linkIdentity({ provider: "github", options: { scopes: opts.scopes, redirectTo: opts.redirectTo } });
  if (error) return { status: "error", unlinked: unlink, message: error.message };
  return { status: "redirecting", unlinked: unlink };
}

/**
 * Session key: the repository an export created whose push then failed. A retry with the same name pushes into it
 * instead of creating a second repository (GitHub would refuse the name anyway). Holds no token.
 */
export const PENDING_KEY = "sqlp.gh.pending";

type PendingRecord = CreatedRepo & { owner?: string };

/**
 * The unfinished repository, only when it belongs to `userId` (the signed-in DataForge account). Without `userId` (the page's first
 * render, before the session is known) any record is returned for the name field only; runGithubExport always checks the owner.
 */
export function readPendingRepo(userId?: string): CreatedRepo | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as PendingRecord | null;
    if (!v || typeof v.fullName !== "string" || typeof v.name !== "string") return null;
    if (userId !== undefined && v.owner !== userId) return null;
    const { owner: _owner, ...repo } = v;
    return repo;
  } catch { return null; }
}
/** Removes this tab's export leftovers when they belong to another account (sign-out, account switch). */
export function dropForeignPending(userId: string | null) {
  try {
    const v = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as PendingRecord | null;
    if (v && v.owner !== userId) sessionStorage.removeItem(PENDING_KEY);
    if (!userId) sessionStorage.removeItem("sqlp.gh.pick");
  } catch { /* storage blocked */ }
}
function writePendingRepo(repo: CreatedRepo | null, owner?: string) {
  try { if (repo) sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...repo, owner })); else sessionStorage.removeItem(PENDING_KEY); } catch { /* storage blocked: a retry then reports the name as taken */ }
}

/**
 * Removes the GitHub token from every saved Supabase session in `storage`, synchronously. For `pagehide` (reload, close,
 * leaving the site), when an async refresh may not finish; the page's memory goes away with it. Returns how many saved
 * sessions held a token. The sign-in itself is kept.
 */
export function scrubSavedGithubToken(storage: Pick<Storage, "length" | "key" | "getItem" | "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage): number {
  if (!storage) return 0;
  let n = 0;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && /^sb-.*-auth-token$/.test(k)) keys.push(k); }
    for (const k of keys) {
      const v = JSON.parse(storage.getItem(k) ?? "null") as Record<string, unknown> | null;
      if (!v || typeof v !== "object" || !("provider_token" in v || "provider_refresh_token" in v)) continue;
      if (v.provider_token) n++;
      delete v.provider_token;
      delete v.provider_refresh_token;
      storage.setItem(k, JSON.stringify(v));
    }
  } catch { /* storage blocked or not JSON: nothing to scrub */ }
  return n;
}

export type ExportResult =
  | { status: "cancelled" }
  | { status: "created"; url: string; private: boolean; forgotten: boolean }
  | { status: "failed"; kind: GithubErrorKind; message: string; tokenKept: boolean; repoUrl?: string };

/**
 * One GitHub export, from the confirmation to the token cleanup. The learner's selection and files are only read,
 * so a failure leaves them as they were, and dropping the token refreshes the session without signing out.
 * The token is dropped after a success and after every failure, except a name that is already taken when nothing
 * was created: the learner can then rename and press Create again without another GitHub round trip.
 * Messages never contain the token.
 */
let inFlight = false;

export async function runGithubExport(
  sb: SupabaseClient,
  token: string,
  opts: { repo: string; private: boolean; description: string; files: Record<string, string>; message: string; confirm: (message: string) => boolean },
  api?: string,
): Promise<ExportResult> {
  // One export at a time per page: a second click (or a second call) while one runs neither asks nor pushes.
  if (inFlight) return { status: "cancelled" };
  inFlight = true;
  try {
    return await runOnce(sb, token, opts, api);
  } finally {
    inFlight = false;
  }
}

async function runOnce(
  sb: SupabaseClient,
  token: string,
  opts: { repo: string; private: boolean; description: string; files: Record<string, string>; message: string; confirm: (message: string) => boolean },
  api?: string,
): Promise<ExportResult> {
  const owner = (await sb.auth.getSession()).data.session?.user.id;
  // Another account's unfinished repository (same tab, after a sign-out or switch) is never resumed.
  const pending = owner ? readPendingRepo(owner) : null;
  const resume = pending && pending.name === opts.repo ? pending : undefined;
  const visibility = opts.private ? "PRIVATE" : "PUBLIC";
  const ask = resume
    ? `Finish the export into your ${visibility} repository "${opts.repo}" (created earlier, push not finished) with ${Object.keys(opts.files).length} files?`
    : `Create the ${visibility} repository "${opts.repo}" on your GitHub account with ${Object.keys(opts.files).length} files?`;
  if (!opts.confirm(ask)) return { status: "cancelled" };
  const forget = () => forgetGithubToken(sb).catch(() => false);
  try {
    const r = await pushToGitHub(token, { repo: opts.repo, private: opts.private, description: opts.description, files: opts.files, message: opts.message, existing: resume }, api);
    writePendingRepo(null);
    return { status: "created", url: r.url, private: r.repo.private, forgotten: await forget() };
  } catch (e) {
    const err = e instanceof GithubError ? e : new GithubError("other", "The export to GitHub did not finish.");
    // Remember a repository this export created, so the retry fills it in. A public one created against a private
    // choice is not remembered: nothing goes into it.
    if (err.repo && err.kind !== "visibility" && owner) writePendingRepo(err.repo, owner);
    else if (err.kind === "visibility") writePendingRepo(null);
    const keep = (err.kind === "exists" && !err.repo) || err.kind === "invalid";
    const forgotten = keep ? false : await forget();
    return { status: "failed", kind: err.kind, message: redactGithubToken(err.message, token), tokenKept: keep || !forgotten, repoUrl: err.repo?.url };
  }
}

/**
 * What the page says after a failed export (without the "could not remove access" note, which the page adds).
 * A public repository created against a private choice gets its own warning, and is never offered for a retry.
 */
export function describeExportFailure(r: Extract<ExportResult, { status: "failed" }>): string {
  if (r.kind === "visibility") {
    return `${r.message} WARNING: this repository is PUBLIC. It holds only GitHub's starter README and none of your work. Open it on GitHub and make it private or delete it before you export again.`;
  }
  const unfinished = r.repoUrl ? " The repository was created but your files were not all added. Your selection is kept: connect GitHub again and press Create with the same name to finish it." : "";
  const after = r.tokenKept ? "" : " GitHub access was removed from this browser; connect again to retry.";
  return `${r.message}${unfinished}${after}`;
}

/**
 * The error Supabase puts in the address after the GitHub step was cancelled or refused
 * (`?error=access_denied&error_description=...`, or the same in the `#` part). Null when there is none.
 */
export function oauthErrorFromUrl(search: string, hash = ""): string | null {
  for (const part of [search, hash.replace(/^#/, "?")]) {
    const q = new URLSearchParams(part);
    const code = q.get("error");
    if (!code) continue;
    if (code === "access_denied") return "GitHub access was not granted, so nothing was exported. Press Connect GitHub to try again.";
    const why = (q.get("error_description") ?? code).replace(/\+/g, " ").slice(0, 200);
    return `Connecting GitHub did not finish: ${redactGithubToken(why)}`;
  }
  return null;
}
