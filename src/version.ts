/** True when `latestRaw` is a higher version than `currentRaw` ("v" prefix optional, compared number by number). */
export function isNewerVersion(latestRaw: string, currentRaw: string): boolean {
  const clean = (v: string) => v.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const a = clean(latestRaw);
  const b = clean(currentRaw);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}
