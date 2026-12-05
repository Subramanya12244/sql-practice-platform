/**
 * Deterministic pseudo-random numbers for the hand-drawn look. Same seed, same sequence, on every platform (32-bit integer
 * maths only), so a note always draws the same wobble on the server, in the browser and in the PDF worker.
 */

/** FNV-1a 32-bit hash of a string. */
export function hashSeed(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for visual jitter. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private readonly next01: () => number;
  constructor(readonly seed: string) {
    this.next01 = mulberry32(hashSeed(seed));
  }
  /** [0, 1) */
  next(): number { return this.next01(); }
  /** [a, b) */
  range(a: number, b: number): number { return a + (b - a) * this.next01(); }
  /** [-amount, amount) */
  jitter(amount: number): number { return amount === 0 ? 0 : (this.next01() * 2 - 1) * amount; }
  /** Integer in [0, n). */
  int(n: number): number { return Math.floor(this.next01() * n); }
  /** An independent stream for a sub-element: changing one element never shifts the wobble of the others. */
  fork(label: string): Rng { return new Rng(`${this.seed}/${label}`); }
}
