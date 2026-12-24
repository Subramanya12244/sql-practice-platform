// Share links (lib/shareLink.ts): the code travels in the URL hash as v1.<base64url(deflate-raw(JSON))>.
import { describe, expect, it } from "vitest";
import { SHARE_MAX_CODE, buildShareUrl, clearShareHash, decodeShare, encodeShare, readShareHash, validatePayload } from "../site/lib/shareLink";

const token = async (p: Parameters<typeof encodeShare>[0]) => {
  const r = await encodeShare(p);
  if (!r.ok) throw new Error(r.error);
  return readShareHash(`#${r.value}`)!;
};
const pack = async (json: string) => {
  const s = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(json)); c.close(); } })
    .pipeThrough(new CompressionStream("deflate-raw") as unknown as TransformStream<Uint8Array, Uint8Array>);
  const buf = new Uint8Array(await new Response(s).arrayBuffer());
  return `v1.${btoa(String.fromCharCode(...buf)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
};

describe("share link round trip", () => {
  it("keeps SQL, language, context and file exactly", async () => {
    const sql = "SELECT c.company_name, COUNT(*) AS n\nFROM customers c\n\tJOIN orders o USING (customer_id)\nGROUP BY 1\nORDER BY n DESC;  \n";
    const t = await token({ lang: "sql", code: sql, ctx: "q:q01-product-revenue" });
    expect(t.startsWith("v1.")).toBe(true);
    expect(t).toMatch(/^v1\.[A-Za-z0-9_-]+$/);
    expect(await decodeShare(t)).toEqual({ ok: true, value: { lang: "sql", code: sql, ctx: "q:q01-product-revenue" } });
    const py = "def f(xs):\n    return [x * 2 for x in xs]\n";
    expect(await decodeShare(await token({ lang: "python", code: py, ctx: "py:two-sum", file: "helper.py" })))
      .toEqual({ ok: true, value: { lang: "python", code: py, ctx: "py:two-sum", file: "helper.py" } });
  });

  it("keeps unicode: accents, CJK, emoji (surrogate pairs), RTL text, quotes and backslashes", async () => {
    const code = "SELECT 'café', '日本語', '👩‍💻🚀', 'مرحبا', E'\\n \"q\" \\\\' AS s; -- ünïcödé";
    expect(await decodeShare(await token({ lang: "sql", code }))).toEqual({ ok: true, value: { lang: "sql", code } });
  });

  it("compresses: a typical query makes a short link", async () => {
    const code = "SELECT * FROM orders WHERE freight > 100 ORDER BY order_date;\n".repeat(40);
    const t = await token({ lang: "sql", code });
    expect(t.length).toBeLessThan(code.length / 4);
  });

  it("buildShareUrl keeps the page path and query and adds the fragment", async () => {
    const r = await buildShareUrl({ lang: "sql", code: "SELECT 1" }, "https://example.test/playground?db=hr");
    expect(r.ok && r.value).toMatch(/^https:\/\/example\.test\/playground\?db=hr#share=v1\./);
  });
});

describe("share link cap", () => {
  it("accepts exactly the cap and refuses one character more, with a clear message", async () => {
    const ok = await encodeShare({ lang: "sql", code: "x".repeat(SHARE_MAX_CODE) });
    expect(ok.ok).toBe(true);
    const over = await encodeShare({ lang: "sql", code: "x".repeat(SHARE_MAX_CODE + 1) });
    expect(over).toEqual({ ok: false, error: expect.stringContaining("8,001 characters") });
    expect(!over.ok && over.error).toMatch(/up to 8,000/);
  });

  it("refuses empty code", async () => {
    expect((await encodeShare({ lang: "sql", code: "   \n" })).ok).toBe(false);
  });

  it("a hand-made link over the cap is refused on open", async () => {
    const r = await decodeShare(await pack(JSON.stringify({ l: "sql", c: "y".repeat(SHARE_MAX_CODE + 5) })));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/8,005 characters/);
  });

  it("a deflate bomb stops at the size limit instead of filling memory", async () => {
    const r = await decodeShare(await pack(JSON.stringify({ l: "sql", c: "a".repeat(500_000) })));
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/too much/) });
  });
});

describe("share link versions and corrupt input never throw", () => {
  it("an unknown version asks for a newer page", async () => {
    const t = (await token({ lang: "sql", code: "SELECT 1" })).replace(/^v1\./, "v2.");
    expect(await decodeShare(t)).toEqual({ ok: false, error: expect.stringMatching(/newer version/) });
  });

  it.each([
    ["empty", ""],
    ["no version", "abcdef"],
    ["bad characters", "v1.<script>alert(1)</script>"],
    ["not base64", "v1.!!!!"],
    ["one stray char", "v1.a"],
    ["valid base64, not deflate", "v1.SGVsbG8gd29ybGQ"],
    ["too long", `v1.${"A".repeat(100_001)}`],
  ])("%s", async (_n, t) => {
    const r = await decodeShare(t);
    expect(r.ok).toBe(false);
  });

  it("a truncated link is refused", async () => {
    const t = await token({ lang: "sql", code: "SELECT customer_id, company_name FROM customers ORDER BY 2;" });
    expect((await decodeShare(t.slice(0, Math.floor(t.length / 2)))).ok).toBe(false);
  });

  it("valid compression with the wrong shape is refused", async () => {
    for (const json of ['"just a string"', "[1,2]", "null", '{"l":"sql","c":42}', '{"l":"html","c":"<b>x</b>"}', '{"l":"sql"}', "{not json"]) {
      expect((await decodeShare(await pack(json))).ok).toBe(false);
    }
  });

  it("drops unsafe or unknown context fields but keeps the code", () => {
    const r = validatePayload({ l: "sql", c: "SELECT 1", x: "<img src=x onerror=alert(1)>", f: "../../etc passwd", extra: { a: 1 } });
    expect(r).toEqual({ ok: true, value: { lang: "sql", code: "SELECT 1" } });
  });
});

describe("hash helpers", () => {
  it("readShareHash only matches share fragments", () => {
    expect(readShareHash("#share=v1.abc")).toBe("v1.abc");
    expect(readShareHash("share=v1.abc")).toBe("v1.abc");
    expect(readShareHash("#solution")).toBeNull();
    expect(readShareHash("")).toBeNull();
  });

  it("clearShareHash removes only a share fragment and keeps path and query", () => {
    window.history.replaceState(null, "", "/playground?db=hr#share=v1.abc");
    clearShareHash();
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe("/playground?db=hr");
    window.history.replaceState(null, "", "/q#hints");
    clearShareHash();
    expect(window.location.hash).toBe("#hints");
  });
});
