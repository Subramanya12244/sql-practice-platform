// In-memory fake of the parts of the Supabase client that the account sync uses. No network, no credentials.
// One FakeServer is the "account"; makeClient(server) is one device's connection to it. Several clients can share a server.
// It simulates: rows and the profile state blob, offline (every call fails like a dropped connection), reads that fail,
// writes that are refused, and a request counter. It does NOT simulate Supabase itself (auth, row-level security, the
// real PostgREST responses, latency, concurrent requests): that needs a staging project.
// See docs/roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md.

type Row = Record<string, unknown>;

export interface FakeServer {
  progress: Map<number, Row>;
  state: Record<string, unknown>;
  mocks: Row[];
  writes: { table: string; op: string }[];
  /** Number of accepted `profiles.update` calls. */
  profileUpdates: number;
  /** Every call fails the way a dropped connection does. */
  offline: boolean;
  /** SELECTs fail (a timeout), writes still work. */
  failReads: boolean;
  /** Writes are refused with an error (a policy failure or a missing table); nothing is stored. */
  failWrites: boolean;
  /** Fail only writes to these tables. */
  failTables: Set<string>;
  signOuts: number;
  /** Milliseconds every request takes, to let other work happen while a request is in flight. */
  delayMs: number;
  /** Every request promise REJECTS (fetch itself threw, e.g. TypeError "Failed to fetch"), instead of resolving with an error. */
  rejectAll: boolean;
}

export function newServer(): FakeServer {
  return { progress: new Map(), state: {}, mocks: [], writes: [], profileUpdates: 0, offline: false, failReads: false, failWrites: false, failTables: new Set(), signOuts: 0, delayMs: 0, rejectAll: false };
}

export function resetServer(s: FakeServer) {
  Object.assign(s, newServer());
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x ?? null));
const rowsOf = (payload: unknown) => ([] as Row[]).concat(payload as never);

export function makeClient(server: FakeServer, userId = "u1") {
  const builder = (table: string) => {
    let op = "select", payload: unknown, single = false;
    const q: Record<string, unknown> = {};
    const result = () => {
      if (server.offline) return { data: null, error: { message: "Failed to fetch" } };
      if (op === "select") {
        if (server.failReads) return { data: null, error: { message: "canceling statement due to statement timeout" } };
        if (table === "progress") return { data: [...server.progress.values()].map(clone), error: null };
        if (table === "profiles") return { data: single ? { id: userId, username: "tester", role: "user", must_change_password: false, state: clone(server.state) } : [], error: null };
        if (table === "mock_sessions") return { data: server.mocks.map(clone), error: null };
        return { data: single ? null : [], error: null };
      }
      if (server.failWrites || server.failTables.has(table)) return { data: null, error: { message: "permission denied for table " + table, code: "42501" } };
      server.writes.push({ table, op });
      if (table === "progress" && op === "upsert") for (const r of rowsOf(payload)) server.progress.set(r.question_number as number, clone(r));
      if (table === "progress" && op === "delete") server.progress.clear();
      if (table === "profiles" && op === "update") { server.state = clone((payload as { state?: Record<string, unknown> }).state ?? server.state); server.profileUpdates++; }
      if (table === "mock_sessions" && op === "insert") server.mocks.push(...rowsOf(payload).map(clone));
      if (table === "mock_sessions" && op === "delete") server.mocks = [];
      return { data: null, error: null };
    };
    for (const name of ["select", "eq", "order", "limit", "in", "neq", "is", "gte"]) q[name] = () => q;
    q.single = () => { single = true; return q; };
    for (const name of ["upsert", "update", "insert", "delete"]) q[name] = (p: unknown) => { op = name; payload = p; return q; };
    q.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
      server.rejectAll ? Promise.reject(new TypeError("Failed to fetch")).then(res, rej) : (server.delayMs ? new Promise<void>((r) => setTimeout(r, server.delayMs)).then(result) : Promise.resolve(result())).then(res, rej);
    return q;
  };
  const session = { user: { id: userId, app_metadata: { provider: "email" } } };
  return {
    from: builder,
    rpc: async () => ({ data: null, error: null }),
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => { server.signOuts++; return {}; },
    },
  };
}
