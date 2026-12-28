export const PALETTES = ["default", "pastel", "ocean", "sage", "mono"];

export function applyTheme(isDark) {
  const root = document.documentElement;

  root.classList.toggle("dark", isDark);
  root.classList.toggle("light", !isDark);

  root.setAttribute("data-theme", isDark ? "dark" : "light");

  document.body.classList.toggle("light-mode", !isDark);
}

export function readPalette(userId) {
  try {
    const saved = localStorage.getItem(`magic_eye_palette:${userId ?? "guest"}`);
    if (saved && PALETTES.includes(saved)) return saved;
  } catch {
    // ignore storage access issues
  }
  return "pastel";
}

export function applyPalette(palette, userId) {
  const next = PALETTES.includes(palette) ? palette : "default";
  const root = document.documentElement;

  if (next === "default") {
    root.removeAttribute("data-palette");
  } else {
    root.setAttribute("data-palette", next);
  }

  try {
    localStorage.setItem(`magic_eye_palette:${userId ?? "guest"}`, next);
  } catch {
    // ignore storage access issues
  }

  return next;
}
