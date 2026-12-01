// ARC-001 client side: username sign-in through the REAL AuthProvider against a fake Supabase client.
// The browser must never ask the server for an email, must only ever sign in with a synthetic address when it
// signs in by username, and must tell people with a real email to use it.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";

const calls = vi.hoisted(() => ({
  rpc: [] as { name: string; args: unknown }[],
  signIn: [] as { email: string; password: string }[],
  rpcResult: { data: null as unknown, error: null as unknown, throws: false },
  authError: null as null | { message: string },
}));

vi.mock("../site/lib/supabase", () => {
  const empty = () => { const q: Record<string, unknown> = {}; for (const n of ["select", "eq", "order", "limit", "in", "single", "upsert", "update", "insert", "delete", "neq", "is", "gte"]) q[n] = () => q; q.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(res); return q; };
  const client = {
    from: empty,
    rpc: async (name: string, args: unknown) => {
      calls.rpc.push({ name, args });
      if (calls.rpcResult.throws) throw new Error("Failed to fetch");
      return { data: calls.rpcResult.data, error: calls.rpcResult.error };
    },
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async (c: { email: string; password: string }) => { calls.signIn.push(c); return { error: calls.authError }; },
      signOut: async () => ({}),
    },
  };
  return { accountsEnabled: true, getSupabase: async () => client, send: () => undefined };
});

import { AuthProvider, friendlyAuthError, resolveLoginAddress, useAuth } from "../site/lib/auth";

let signIn!: (login: string, password: string) => Promise<void>;
function Grab() { signIn = useAuth().signIn; return null; }
async function mount() {
  render(<AuthProvider><Grab /></AuthProvider>);
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
}
const attempt = (login: string) => signIn(login, "pw-123456").then(() => "ok", (e: Error) => e.message);

afterEach(() => {
  cleanup();
  calls.rpc.length = 0; calls.signIn.length = 0;
  calls.rpcResult = { data: null, error: null, throws: false };
  calls.authError = null;
});

describe("username sign-in (ARC-001)", () => {
  it("asks only login_address_for_username and signs in with the synthetic address it returns", async () => {
    await mount();
    calls.rpcResult.data = "bob@users.sqlpractice.local"; // e.g. the stored address of a renamed account `bob1`
    expect(await attempt("bob1")).toBe("ok");
    expect(calls.rpc).toEqual([{ name: "login_address_for_username", args: { u: "bob1" } }]);
    expect(calls.signIn).toEqual([{ email: "bob@users.sqlpractice.local", password: "pw-123456" }]);
  });

  it("never calls the old email_for_username function", async () => {
    await mount();
    await attempt("alice");
    await attempt("alice@example.com");
    expect(calls.rpc.map((c) => c.name)).not.toContain("email_for_username");
  });

  it("ignores any non-synthetic address the server might return and falls back to the derived one", async () => {
    await mount();
    calls.rpcResult.data = "someone.real@example.com"; // an old or compromised function: must not be trusted or used
    await attempt(" Alice ");
    expect(calls.signIn[0].email).toBe("alice@users.sqlpractice.local");
  });

  it("falls back to the derived address when the function is missing, errors or the network fails", async () => {
    await mount();
    calls.rpcResult.error = { message: "function public.login_address_for_username(u => text) does not exist" };
    await attempt("carol");
    calls.rpcResult.error = null;
    calls.rpcResult.throws = true;
    await attempt("dave");
    expect(calls.signIn.map((c) => c.email)).toEqual(["carol@users.sqlpractice.local", "dave@users.sqlpractice.local"]);
  });

  it("signs in with a typed email as is, without any lookup", async () => {
    await mount();
    await attempt("  Real.Person@Example.com ");
    expect(calls.rpc).toEqual([]);
    expect(calls.signIn[0].email).toBe("Real.Person@Example.com");
  });

  it("tells a username sign-in that failed to use the account email, and keeps the plain message for email sign-in", async () => {
    await mount();
    calls.authError = { message: "Invalid login credentials" };
    expect(await attempt("realuser")).toMatch(/sign in with that email/i);
    expect(await attempt("realuser@example.com")).toBe("Wrong username or password.");
  });
});

describe("helpers", () => {
  it("resolveLoginAddress trims, lowercases and survives odd answers", async () => {
    const fake = (data: unknown) => ({ rpc: async () => ({ data, error: null }) }) as never;
    expect(await resolveLoginAddress(fake("Zed@Users.SqlPractice.Local"), "Zed")).toBe("zed@users.sqlpractice.local");
    expect(await resolveLoginAddress(fake(null), " Zed ")).toBe("zed@users.sqlpractice.local");
    expect(await resolveLoginAddress(fake(42), "zed")).toBe("zed@users.sqlpractice.local");
    expect(await resolveLoginAddress(fake("zed@users.sqlpractice.local.evil.test"), "zed")).toBe("zed@users.sqlpractice.local");
  });

  it("friendlyAuthError keeps its old messages", () => {
    expect(friendlyAuthError("Invalid login credentials")).toBe("Wrong username or password.");
    expect(friendlyAuthError("Invalid login credentials", true)).toContain("email");
    expect(friendlyAuthError("Something else", true)).toBe("Something else");
  });
});
