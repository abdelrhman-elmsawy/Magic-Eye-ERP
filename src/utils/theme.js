export function applyTheme(isDark) {
  const root =
    document.documentElement;

  root.classList.toggle(
    "dark",
    isDark
  );

  root.setAttribute(
    "data-theme",
    isDark
      ? "dark"
      : "light"
  );

  document.body.classList.toggle(
    "light-mode",
    !isDark
  );
}
