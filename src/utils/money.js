const currency=
new Intl.NumberFormat(
"en-US",
{
style:"currency",
currency:"EGP"
}
);

const currencyFormatter =
  new Intl.NumberFormat(
    "en-US",
    {
      style: "currency",
      currency: "EGP"
    }
  );

export function money(v) {
  return currencyFormatter.format(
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
