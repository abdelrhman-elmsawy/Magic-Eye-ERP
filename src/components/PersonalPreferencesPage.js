import { useEffect, useState } from "react";
import {
  Languages,
  Moon,
  Palette,
  Sun
} from "lucide-react";

import PageHeader from "./ui/PageHeader";
import { PALETTES, applyPalette, readPalette } from "../utils/theme";
import { t as translate } from "../utils/i18n";

export default function PersonalPreferencesPage({
  user,
  theme = "dark",
  setTheme,
  language = "ar",
  setLanguage
}) {
  const [palette, setPalette] = useState(() => readPalette(user?.id));

  useEffect(() => {
    setPalette(readPalette(user?.id));
  }, [user?.id]);

  function handlePaletteChange(nextPalette) {
    setPalette(applyPalette(nextPalette, user?.id));
  }

  const t = language === "ar"
    ? {
        title: "تفضيلاتي",
        description: (
          <>
            خصص طريقة استخدامك لـ <bdi dir="ltr">Magic Eye ERP</bdi>
          </>
        ),
        appearance: "المظهر",
        appearanceHint: "اختر المظهر المناسب لك",
        dark: "الوضع الداكن",
        light: "الوضع الفاتح",
        palette: "لوحة الألوان",
        paletteHint: "اختر لوحة الألوان المفضلة للواجهة",
        language: "لغة الواجهة",
        languageHint: "يمكنك تغيير اللغة في أي وقت، وسيتم تطبيقها فورًا",
        arabic: "العربية",
        english: "English",
        account: "الحساب الحالي",
        savedLocally: "يتم حفظ هذه التفضيلات لهذا الحساب على هذا الجهاز فقط.",
        active: "محدد"
      }
    : {
        title: "Personal Preferences",
        description: "Customize your Magic Eye ERP experience",
        appearance: "Appearance",
        appearanceHint: "Choose the theme that works best for you",
        dark: "Dark mode",
        light: "Light mode",
        palette: "Color palette",
        paletteHint: "Choose your preferred color palette for the interface",
        language: "Interface language",
        languageHint: "You can change the language at any time. Changes apply immediately.",
        arabic: "العربية",
        english: "English",
        account: "Current account",
        savedLocally: "These preferences are saved for this account on this device only.",
        active: "Selected"
      };

  const optionClass = (active) =>
    `app-choice-card flex min-h-14 items-center justify-between gap-3 rounded-2xl px-4 py-3 text-start font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400 ${
      active ? "is-active" : ""
    }`;

  return (
    <div className="app-page">
      <PageHeader title={t.title} description={t.description} />

      <div className="app-surface app-section space-y-7">
        <section aria-labelledby="personal-appearance-title">
          <div className="mb-3">
            <h2 id="personal-appearance-title" className="text-base font-semibold">{t.appearance}</h2>
            <p className="mt-1 text-sm text-slate-400">{t.appearanceHint}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme?.("dark")} className={optionClass(theme === "dark")}>
              <span className="flex items-center gap-3"><Moon size={18} aria-hidden="true" />{t.dark}</span>
              {theme === "dark" && <span className="app-choice-card__badge text-xs">{t.active}</span>}
            </button>
            <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme?.("light")} className={optionClass(theme === "light")}>
              <span className="flex items-center gap-3"><Sun size={18} aria-hidden="true" />{t.light}</span>
              {theme === "light" && <span className="app-choice-card__badge text-xs">{t.active}</span>}
            </button>
          </div>
        </section>

        <section aria-labelledby="personal-palette-title">
          <div className="mb-3">
            <h2 id="personal-palette-title" className="text-base font-semibold flex items-center gap-2">
              <Palette size={17} aria-hidden="true" />
              {t.palette}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{t.paletteHint}</p>
          </div>

          <div className="cb-palette-bar flex-wrap" role="group" aria-label={t.palette}>
            {PALETTES.map((item) => (
              <button
                key={item}
                type="button"
                className={palette === item ? "cb-palette-pill is-active" : "cb-palette-pill"}
                aria-pressed={palette === item}
                onClick={() => handlePaletteChange(item)}
              >
                {translate(language, `palette.${item}`)}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="personal-language-title">
          <div className="mb-3">
            <h2 id="personal-language-title" className="text-base font-semibold">{t.language}</h2>
            <p className="mt-1 text-sm text-slate-400">{t.languageHint}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" aria-pressed={language === "ar"} onClick={() => setLanguage?.("ar")} className={optionClass(language === "ar")}>
              <span className="flex items-center gap-3"><Languages size={18} aria-hidden="true" />{t.arabic}</span>
              {language === "ar" && <span className="app-choice-card__badge text-xs">{t.active}</span>}
            </button>
            <button type="button" aria-pressed={language === "en"} onClick={() => setLanguage?.("en")} className={optionClass(language === "en")}>
              <span className="flex items-center gap-3"><Languages size={18} aria-hidden="true" />{t.english}</span>
              {language === "en" && <span className="app-choice-card__badge text-xs">{t.active}</span>}
            </button>
          </div>
        </section>

        <section className="app-surface--subtle rounded-2xl p-4">
          <p className="text-xs text-slate-400">{t.account}</p>
          <p className="mt-1 font-semibold">{user?.username || "—"}</p>
          <p className="mt-1 text-xs text-slate-500">{t.savedLocally}</p>
        </section>
      </div>
    </div>
  );
}
