import escape from "lodash.escape"; // We need a proper HTML escaping library

// Simple utility to clean/trim strings
export function clean(v) {
  return String(v || "").trim();
}

// Basic HTML sanitizer/escaper for displaying user-generated content
// This prevents XSS attacks by converting special HTML characters to their entity equivalents.
export function safeText(value, maxLength = -1) {
  if (value === null || value === undefined) {
    return "-";
  }
  let text = String(value);
  text = escape(text); // Use a library like 'lodash.escape' or a custom function to escape HTML entities

  if (maxLength > 0 && text.length > maxLength) {
    return text.slice(0, maxLength) + "...";
  }
  return text;
}
