/** Reject with `message` if `work` has not settled after `ms`. The work itself is not cancelled; its late result is ignored. */
export function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
