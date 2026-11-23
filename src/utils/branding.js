import originalLogo from "../logo.png";

export const DEFAULT_LOGO = originalLogo;

export function logoOrDefault(value) {
  return typeof value === "string" && value.trim()
    ? value
    : DEFAULT_LOGO;
}
