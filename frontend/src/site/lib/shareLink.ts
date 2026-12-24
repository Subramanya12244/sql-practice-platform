/**
 * Share links: a learner's code travels inside the URL hash, so no server stores it and nothing leaves the browser except
 * the link the learner chooses to paste somewhere.
 *
 *   https://…/questions/q01-product-revenue#share=v1.<base64url(deflate-raw(JSON))>
 *
 * The JSON is `{ l: "sql" | "python", c: code, x?: page context, f?: file name }`. The `v1.` prefix versions the format:
 * a later format gets a new prefix, and this reader refuses prefixes it does not know with a clear message.
 *
 * The hash never reaches the server (browsers do not send it), and decoding never throws into the page: every failure
 * becomes `{ ok: false, error }`. Decoded code is plain text for the editor only; nothing here renders it as HTML.
 */

export type ShareLanguage = "sql" | "python";

export interface SharePayload {
  lang: ShareLanguage;
  code: string;
  /** Where the code was written, e.g. `q:q01-product-revenue`, `pg:northwind`, `py:two-sum`. Informational. */
  ctx?: string;
  /** Python: the workspace file the code came from (e.g. `solution.py`). */
  file?: string;
}

export type ShareResult<T> = { ok: true; value: T } | { ok: false; error: string };

export const SHARE_VERSION = 1;
/** Same cap as the account sync of a saved query (account.ts keeps the first 8,000 characters). */
export const SHARE_MAX_CODE = 8000;
const HASH_KEY = "share";
/** Longest token accepted from a URL: far above what 8,000 characters of code compress to. */
const MAX_TOKEN = 100_000;
/** Longest decompressed JSON accepted: 8,000 characters escaped as \uXXXX stay under this. Stops a deflate bomb early. */
const MAX_JSON_BYTES = 64 * 1024;
const MAX_CTX = 200;
const MAX_FILE = 100;

export const tooLongMessage = (n: number) =>
  `This code is ${n.toLocaleString("en-US")} characters long. A share link holds up to ${SHARE_MAX_CODE.toLocaleString("en-US")}: shorten it, or download the file and send that instead.`;

/** True when this browser can make and read share links (CompressionStream with deflate-raw). */
export function shareSupported(): boolean {
  try {
    if (typeof CompressionStream !== "function" || typeof DecompressionStream !== "function") return false;
    new CompressionStream("deflate-raw");
    return true;
  } catch {
    return false;
  }
}

/** Runs bytes through a (de)compression stream, stopping once the output passes `max` bytes (returns null then). */
async function pump(bytes: Uint8Array, transform: CompressionStream | DecompressionStream, max: number): Promise<Uint8Array | null> {
  const source = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(bytes);
      c.close();
    },
  });
  const reader = source.pipeThrough(transform as unknown as TransformStream<Uint8Array, Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(token: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const b64 = token.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Checks a decoded value field by field: only known, string-typed, size-capped fields survive. */
export function validatePayload(raw: unknown): ShareResult<SharePayload> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "This share link is damaged: it holds no code." };
  const o = raw as Record<string, unknown>;
  if (o.l !== "sql" && o.l !== "python") return { ok: false, error: "This share link is damaged: its language is not SQL or Python." };
  if (typeof o.c !== "string") return { ok: false, error: "This share link is damaged: it holds no code." };
  if (o.c.length > SHARE_MAX_CODE) return { ok: false, error: tooLongMessage(o.c.length) };
  const value: SharePayload = { lang: o.l, code: o.c };
  if (typeof o.x === "string" && o.x.length <= MAX_CTX && /^[\w:.-]+$/.test(o.x)) value.ctx = o.x;
  if (typeof o.f === "string" && o.f.length <= MAX_FILE && /^[\w./-]+$/.test(o.f)) value.file = o.f;
  return { ok: true, value };
}

/** The hash fragment (`share=v1.…`, no leading #) for this code, or the reason it cannot be shared. */
export async function encodeShare(p: SharePayload): Promise<ShareResult<string>> {
  if (typeof p.code !== "string" || !p.code.trim()) return { ok: false, error: "There is no code to share yet." };
  if (p.code.length > SHARE_MAX_CODE) return { ok: false, error: tooLongMessage(p.code.length) };
  if (!shareSupported()) return { ok: false, error: "This browser cannot make share links. Download the file instead." };
  try {
    const json = JSON.stringify({ l: p.lang, c: p.code, ...(p.ctx ? { x: p.ctx } : {}), ...(p.file ? { f: p.file } : {}) });
    const packed = await pump(new TextEncoder().encode(json), new CompressionStream("deflate-raw"), MAX_TOKEN);
    if (!packed) return { ok: false, error: tooLongMessage(p.code.length) };
    return { ok: true, value: `${HASH_KEY}=v${SHARE_VERSION}.${toBase64Url(packed)}` };
  } catch {
    return { ok: false, error: "The share link could not be made in this browser. Download the file instead." };
  }
}

/** The full link: this page's address (path and query kept) with the share fragment. */
export async function buildShareUrl(p: SharePayload, base = `${window.location.origin}${window.location.pathname}${window.location.search}`): Promise<ShareResult<string>> {
  const frag = await encodeShare(p);
  return frag.ok ? { ok: true, value: `${base}#${frag.value}` } : frag;
}

/** The share token in a hash (`#share=v1.…`), or null when the hash is not a share link at all. */
export function readShareHash(hash: string): string | null {
  const m = /^#?share=(.*)$/s.exec(hash);
  return m ? m[1] : null;
}

/** Decodes a token from `readShareHash`. Never throws: corrupt, unknown-version, oversize or wrong-shape input is an error result. */
export async function decodeShare(token: string): Promise<ShareResult<SharePayload>> {
  try {
    if (typeof token !== "string" || !token) return { ok: false, error: "This share link is empty." };
    if (token.length > MAX_TOKEN) return { ok: false, error: "This share link is too long to open." };
    const m = /^v(\d+)\.(.+)$/s.exec(token);
    if (!m) return { ok: false, error: "This share link is damaged: part of it may be missing." };
    if (Number(m[1]) !== SHARE_VERSION) return { ok: false, error: "This share link was made by a newer version of DataForge. Reload the page and try again." };
    if (!shareSupported()) return { ok: false, error: "This browser cannot open share links. Try a current Chrome, Edge, Firefox or Safari." };
    const bytes = fromBase64Url(m[2]);
    if (!bytes) return { ok: false, error: "This share link is damaged: part of it may be missing." };
    const json = await pump(bytes, new DecompressionStream("deflate-raw"), MAX_JSON_BYTES);
    if (!json) return { ok: false, error: "This share link holds too much to open." };
    return validatePayload(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json)));
  } catch {
    return { ok: false, error: "This share link is damaged: part of it may be missing." };
  }
}

/** Removes the share fragment from the address bar without a navigation or a new history entry. */
export function clearShareHash(): void {
  try {
    if (readShareHash(window.location.hash) === null) return;
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
  } catch {
    /* ignore: a sandboxed frame may refuse; the link then simply stays in the address bar */
  }
}
