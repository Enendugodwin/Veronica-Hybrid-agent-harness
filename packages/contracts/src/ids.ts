/**
 * Id helpers. `crypto.randomUUID` where available (all modern browsers, Node 19+,
 * and the Android client uses UUID.randomUUID()) with a deterministic-enough
 * fallback for older WebViews.
 */
export function newId(prefix = ""): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  const raw =
    typeof g.crypto?.randomUUID === "function"
      ? g.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${raw}` : raw;
}

export function now(): number {
  return Date.now();
}
