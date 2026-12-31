/** True when more than six calendar months have passed since the last legal check. */
export function isStale(lastReview: string, today: Date): boolean {
  const [y, m, d] = lastReview.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(y, m - 1 + 6 + 1, 0).getDate();
  const limit = new Date(y, m - 1 + 6, Math.min(d, lastDay), 23, 59, 59, 999);
  return today > limit;
}
