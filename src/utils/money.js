export const currency =
  new Intl.NumberFormat(
    "en-US",
    {
      style: "currency",
      currency: "EGP"
    }
  );

export function money(v) {
  const n = Number(v);

  return currency.format(
    Number.isFinite(n)
      ? n
      : 0
  );
}