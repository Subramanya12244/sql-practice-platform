/** Deterministic resting tilt for a sticker, from any string. Same on server and client (no Math.random in render). */
export function stickerRotation(seed: string, maxDeg = 3.5): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const unit = ((h >>> 0) % 2001) / 1000 - 1; // -1 .. 1
  return Math.round(unit * maxDeg * 10) / 10;
}
