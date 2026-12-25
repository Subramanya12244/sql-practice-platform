import type { SupabaseClient } from "@supabase/supabase-js";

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
