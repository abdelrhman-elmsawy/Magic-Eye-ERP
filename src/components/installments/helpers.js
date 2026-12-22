export const INSTALLMENTS_PAGE_SIZE = 10;

export const DEFAULT_INSTALLMENT_FORM = {
  customer_id: "",
  customer_name: "",
  phone: "",
  product_name: "",
  total: "",
  paid: "",
  months: ""
};

export function filterInstallments(installments = [], search = "") {
  const q = String(search).trim().toLowerCase();
  return installments.filter(
    (x) =>
      String(x.customer_name || "").toLowerCase().includes(q) ||
      String(x.phone || "").includes(search) ||
      String(x.product_name || "").toLowerCase().includes(q)
  );
}
