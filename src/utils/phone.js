import { clean } from "./strings";

export function normalizePhone(phone) {
  let value = clean(phone)
    .replace(/\D/g, "");

  if (value.startsWith("0020")) {
    value = value.slice(2);
  }

  if (value.startsWith("0")) {
    value = "20" + value.slice(1);
  }

  return value;
}