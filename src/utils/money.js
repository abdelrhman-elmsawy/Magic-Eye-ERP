
const defaultCurrencyFormatter =
  new Intl.NumberFormat(
    "en-US",
    {
      style: "currency",
      currency: "EGP"
    }
  );

export function money(v) {
  return defaultCurrencyFormatter.format(
    Number(v) || 0
  );
}

export const currency =
  new Intl.NumberFormat(
    "en-US",
    {
      style: "currency",
      currency: "EGP"
    }
  );
