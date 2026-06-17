import {
  useEffect,
  useState
} from "react";

import {
  Moon,
  Sun
} from "lucide-react";

function applyTheme(isDark) {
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

export default function ThemeToggle() {
  const [dark, setDark] =
    useState(true);

  /* =========================
     INIT
  ========================= */

  useEffect(() => {
    const media =
      window.matchMedia(
        "(prefers-color-scheme: dark)"
      );

    const saved =
      localStorage.getItem(
        "theme"
      );

    const mode =
      saved
        ? saved ===
          "dark"
        : media.matches;

    setDark(mode);
    applyTheme(mode);

    const listener =
      (e) => {
        const hasSaved =
          localStorage.getItem(
            "theme"
          );

        if (
          !hasSaved
        ) {
          setDark(
            e.matches
          );

          applyTheme(
            e.matches
          );
        }
      };

    media.addEventListener?.(
      "change",
      listener
    );

    return () =>
      media.removeEventListener?.(
        "change",
        listener
      );
  }, []);

  /* =========================
     TOGGLE
  ========================= */

  function toggle() {
    const next =
      !dark;

    setDark(next);

    localStorage.setItem(
      "theme",
      next
        ? "dark"
        : "light"
    );

    applyTheme(next);
  }

  return (
    <button
      onClick={toggle}
      title={
        dark
          ? "Switch to Light Mode"
          : "Switch to Dark Mode"
      }
      aria-label={
        dark
          ? "Switch to Light Mode"
          : "Switch to Dark Mode"
      }
      className="h-11 min-w-[130px] px-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 transition-all duration-300 flex items-center justify-center gap-2 font-medium"
    >
      {dark ? (
        <>
          <Sun
            size={16}
          />
          Light
        </>
      ) : (
        <>
          <Moon
            size={16}
          />
          Dark
        </>
      )}
    </button>
  );
}