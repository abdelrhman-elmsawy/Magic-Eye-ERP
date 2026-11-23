export function num(v) {
  const n = Number(v);
  return Number.isFinite(n)
    ? n
    : 0;
}