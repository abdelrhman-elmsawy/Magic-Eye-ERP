import { clean } from "./strings"; // Import centralized clean utility

export function normalizePhone(phone) {
  return clean(phone)
    .replace(/\D/g, "")
    .replace(/^0/, "20");
}
