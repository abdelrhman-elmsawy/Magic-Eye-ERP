import escape from "lodash.escape";
import originalLogo from "../logo.png";

export const DEFAULT_LOGO = originalLogo;

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpe?g|gif|webp|avif|bmp|x-icon);base64,([A-Za-z0-9+/=]+)$/i;

const SAFE_RELATIVE_PATH_RE =
  /^(\/(?!\/)|\.\/)([A-Za-z0-9._~:/?#[\]@!$'()*+,;=%-]+)$/;

export function sanitizeLogoUrl(value) {
  if (typeof value !== "string") {
    return DEFAULT_LOGO;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return DEFAULT_LOGO;
  }

  const compactData = trimmed.replace(/\s+/g, "");
  const dataMatch = SAFE_DATA_IMAGE_RE.exec(compactData);
  if (dataMatch) {
    return escape(
      `data:image/${dataMatch[1].toLowerCase()};base64,${dataMatch[2]}`
    );
  }

  const relMatch = SAFE_RELATIVE_PATH_RE.exec(trimmed);
  if (relMatch) {
    try {
      return escape(encodeURI(decodeURI(`${relMatch[1]}${relMatch[2]}`)));
    } catch {
      return DEFAULT_LOGO;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return escape(parsed.href);
    }
  } catch {
    return DEFAULT_LOGO;
  }

  return DEFAULT_LOGO;
}

export function logoOrDefault(value) {
  return sanitizeLogoUrl(value);
}
