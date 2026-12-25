// J1 (production closure, Dec 25): share links are an exact round trip. encode → decode returns the very same string (=== on the
// code, not a normalised copy) for text siteShareLink.test.ts did not pin: combining marks (no NFC/NFD normalisation), ZWJ emoji,
// CRLF and lone CR, tabs, trailing whitespace, control characters, a lone surrogate, U+2028, a BOM, and inputs at the 8,000
// character cap in their worst encodings (incompressible, all-escaped). Over the cap is refused cleanly; malformed tokens fail
// safely (an error result, never a throw, never partial code).
import { describe, expect, it } from "vitest";
import { SHARE_MAX_CODE, buildShareUrl, decodeShare, encodeShare, readShareHash } from "../site/lib/shareLink";

async function roundTrip(code: string, lang: "sql" | "python" = "sql") {
  const url = await buildShareUrl({ lang, code, ctx: "q:q01-product-revenue", file: lang === "python" ? "solution.py" : undefined }, "https://example.test/questions/q01-product-revenue?tab=1");
  if (!url.ok) throw new Error(url.error);
  // What a browser hands back: the hash of the parsed URL.
  const hash = new URL(url.value).hash;
  const token = readShareHash(hash);
  expect(token).not.toBeNull();
  const back = await decodeShare(token!);
  if (!back.ok) throw new Error(back.error);
  return { back: back.value, url: url.value };
}

/** Deterministic pseudo-random text (incompressible enough to stress the token length). */
function noise(n: number, seed = 7): string {
  let x = seed;
  let s = "";
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    s += String.fromCharCode(33 + (x % 94));
  }
  return s;
}

describe("exact round trip", () => {
  it.each([
    ["ASCII with quotes and backslashes", "SELECT 'it''s', \"Col\", E'\\\\n' FROM t WHERE a LIKE '%\\_%';"],
    ["combining marks stay decomposed (no normalisation)", "SELECT 'Cafe\u0301', 'n\u0303', 'e\u0301\u0302\u0323' AS x"],
    ["precomposed stays precomposed", "SELECT 'Café', 'ñ'"],
    ["ZWJ emoji sequences and skin tones", "-- 👩‍👩‍👧‍👦 👍🏽 🏳️‍🌈\nSELECT '🧪' AS e"],
    ["CRLF, lone CR and LF mixed", "SELECT 1\r\nFROM t\rWHERE x\n  AND y\r\n"],
    ["tabs and trailing whitespace", "\tSELECT\ta,\t b   \n\t\tFROM t   \t\n\n"],
    ["control characters and NUL", "SELECT '\u0000\u0001\u0007\u001b\u007f' AS c"],
    ["U+2028 / U+2029 and a BOM", "\ufeffSELECT '\u2028\u2029' AS s"],
    ["a lone surrogate survives", "SELECT '\ud83d' AS half"],
    ["RTL and CJK", "SELECT 'مرحبا', '漢字', 'עברית'"],
  ])("%s", async (_label, code) => {
    const { back } = await roundTrip(code);
    expect(back.code === code).toBe(true);
    expect(back.code.length).toBe(code.length);
    expect(back.lang).toBe("sql");
  });

  it("Python keeps its indentation and file name exactly", async () => {
    const code = "def f(xs):\n    for x in xs:\n\tif x:\n            yield x  \n";
    const { back } = await roundTrip(code, "python");
    expect(back).toEqual({ lang: "python", code, ctx: "q:q01-product-revenue", file: "solution.py" });
  });

  it("a long multiline query (500 lines) round-trips", async () => {
    const code = Array.from({ length: 500 }, (_, i) => `  , col_${i} -- line ${i}`).join("\n").slice(0, SHARE_MAX_CODE);
    expect((await roundTrip(code)).back.code).toBe(code);
  });
});

describe("the 8,000 character cap, in its worst encodings", () => {
  it("incompressible text exactly at the cap round-trips; one more character is refused with the cap message", async () => {
    const code = noise(SHARE_MAX_CODE);
    const { back, url } = await roundTrip(code);
    expect(back.code).toBe(code);
    expect(url.length).toBeLessThan(20_000);
    const over = await encodeShare({ lang: "sql", code: noise(SHARE_MAX_CODE + 1) });
    expect(over).toEqual({ ok: false, error: expect.stringMatching(/8,001 characters.*up to 8,000/) });
  });

  it("all-escaped content at the cap (control characters: 6 JSON bytes each) still decodes", async () => {
    const code = "\u0001".repeat(SHARE_MAX_CODE);
    expect((await roundTrip(code)).back.code).toBe(code);
  });

  it("the cap counts UTF-16 code units, the same way on both ends: 4,000 emoji pass, one more is refused", async () => {
    const code = "😀".repeat(SHARE_MAX_CODE / 2);
    expect(code.length).toBe(SHARE_MAX_CODE);
    expect((await roundTrip(code)).back.code).toBe(code);
    expect((await encodeShare({ lang: "sql", code: `${code}x` })).ok).toBe(false);
  });
});

describe("malformed links fail safely", () => {
  it.each([
    ["empty", ""],
    ["version only", "v1."],
    ["not base64url", "v1.abc$def"],
    ["padding characters", "v1.YWJj=="],
    ["random bytes that are not deflate", "v1.AAAAAAAAAAAA"],
    ["a future version", "v9.AAAA"],
    ["garbage without a version", "hello"],
  ])("%s → an error result, no code", async (_label, token) => {
    const r = await decodeShare(token);
    expect(r.ok).toBe(false);
    expect("value" in r).toBe(false);
    expect(!r.ok && r.error.length).toBeGreaterThan(10);
  });

  it("a truncated real link never yields partial code", async () => {
    const enc = await encodeShare({ lang: "sql", code: noise(2000) });
    if (!enc.ok) throw new Error(enc.error);
    const token = readShareHash(`#${enc.value}`)!;
    for (const cut of [token.length - 1, Math.floor(token.length / 2), 5]) {
      const r = await decodeShare(token.slice(0, cut));
      if (r.ok) throw new Error(`a link cut at ${cut} decoded`);
    }
  });

  it("invalid UTF-8 inside a valid deflate stream is refused (fatal decoder), not replaced with U+FFFD", async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('{"l":"sql","c":"'), 0xff, 0xfe, ...new TextEncoder().encode('"}')]);
    const s = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes); c.close(); } }).pipeThrough(new CompressionStream("deflate-raw") as unknown as TransformStream<Uint8Array, Uint8Array>);
    const buf = new Uint8Array(await new Response(s).arrayBuffer());
    const token = `v1.${btoa(String.fromCharCode(...buf)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
    expect((await decodeShare(token)).ok).toBe(false);
  });
});
