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

/**
 * Before connecting again: Supabase refuses to link a GitHub identity that is already linked to this
 * account (`identity_already_exists`), so a learner whose token was dropped could never get a new one.
 * Unlinking the old GitHub identity first lets linkIdentity ask GitHub for a fresh token. The GitHub
 * identity is used only for the export, and an account whose only identity is GitHub is left alone.
 */
export async function unlinkOldGithub(sb: SupabaseClient): Promise<void> {
  const { data, error } = await sb.auth.getUserIdentities();
  if (error || !data) return;
  const github = data.identities.find((i) => i.provider === "github");
  if (!github || data.identities.length < 2) return;
  const res = await sb.auth.unlinkIdentity(github);
  if (res.error) throw res.error;
}
