import {
  useEffect,
  useState
} from "react";

import {
  Moon,
  Sun,
  Languages,
  Save,
  Building2,
  Upload,
  RotateCcw,
  CheckCircle2,
  Image
} from "lucide-react";

const DEFAULTS = {
  company_name:
    "Magic Eye Store",
  logo: "",
  theme: "dark",
  language: "en"
};

export default function SettingsPage({
  theme = "dark",
  setTheme,
  language = "en",
  setLanguage
}) {
  const [companyName, setCompanyName] =
    useState(
      DEFAULTS.company_name
    );

  const [logo, setLogo] =
    useState("");

  const [saving, setSaving] =
    useState(false);

  const [saved, setSaved] =
    useState(false);

  /* =========================
     LOAD
  ========================= */

  useEffect(() => {
    try {
      const raw =
        localStorage.getItem(
          "app_settings"
        );

      if (!raw) return;

      const data =
        JSON.parse(raw);

      setCompanyName(
        data.company_name ||
          DEFAULTS.company_name
      );

      setLogo(
        data.logo || ""
      );

    } catch {}
  }, []);

  /* =========================
     SAVE
  ========================= */

  function saveSettings() {
    setSaving(true);

    const payload = {
      company_name:
        companyName.trim() ||
        DEFAULTS.company_name,
      logo,
      theme,
      language
    };

    localStorage.setItem(
      "app_settings",
      JSON.stringify(
        payload
      )
    );

    setTimeout(() => {
      setSaving(false);
      setSaved(true);

      setTimeout(
        () =>
          setSaved(
            false
          ),
        1800
      );
    }, 500);
  }

  /* =========================
     RESET
  ========================= */

  function resetSettings() {
    const ok =
      window.confirm(
        "Reset all settings?"
      );

    if (!ok) return;

    localStorage.removeItem(
      "app_settings"
    );

    setCompanyName(
      DEFAULTS.company_name
    );

    setLogo("");

    setTheme(
      DEFAULTS.theme
    );

    setLanguage(
      DEFAULTS.language
    );
  }

  /* =========================
     LOGO
  ========================= */

  function handleLogo(e) {
    const file =
      e.target.files?.[0];

    if (!file) return;

    if (
      !file.type.startsWith(
        "image/"
      )
    ) {
      alert(
        "Image only"
      );
      return;
    }

    if (
      file.size >
      2 *
        1024 *
        1024
    ) {
      alert(
        "Max size 2MB"
      );
      return;
    }

    const reader =
      new FileReader();

    reader.onload =
      () =>
        setLogo(
          reader.result
        );

    reader.readAsDataURL(
      file
    );
  }

  /* ========================= */

  const t =
    language === "ar"
      ? {
          title:
            "الإعدادات",
          company:
            "اسم الشركة",
          theme:
            "المظهر",
          lang:
            "اللغة",
          dark:
            "داكن",
          light:
            "فاتح",
          arabic:
            "العربية",
          english:
            "English",
          logo:
            "الشعار",
          save:
            "حفظ الإعدادات",
          reset:
            "إعادة الضبط",
          done:
            "تم الحفظ"
        }
      : {
          title:
            "Settings",
          company:
            "Company Name",
          theme:
            "Theme",
          lang:
            "Language",
          dark:
            "Dark",
          light:
            "Light",
          arabic:
            "Arabic",
          english:
            "English",
          logo:
            "Logo",
          save:
            "Save Settings",
          reset:
            "Reset Settings",
          done:
            "Saved Successfully"
        };

  return (
    <div className="space-y-6">

      <div>
        <h1 className="text-3xl font-bold">
          {t.title}
        </h1>
      </div>

      <div className="rounded-3xl border border-white/10 bg-white/5 p-6 space-y-6">

        {/* COMPANY */}

        <div>
          <label className="block mb-2 text-sm text-slate-400">
            {t.company}
          </label>

          <div className="relative">

            <Building2
              size={16}
              className="absolute left-3 top-3.5 text-slate-400"
            />

            <input
              value={
                companyName
              }
              onChange={(e) =>
                setCompanyName(
                  e.target
                    .value
                )
              }
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-4"
            />

          </div>
        </div>

        {/* THEME */}

        <div>
          <label className="block mb-2 text-sm text-slate-400">
            {t.theme}
          </label>

          <div className="grid grid-cols-2 gap-3">

            <button
              onClick={() =>
                setTheme(
                  "dark"
                )
              }
              className={`h-11 rounded-2xl border ${
                theme === "dark"
                  ? "bg-indigo-600 border-indigo-600"
                  : "bg-white/5 border-white/10"
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Moon size={16} />
                {t.dark}
              </div>
            </button>

            <button
              onClick={() =>
                setTheme(
                  "light"
                )
              }
              className={`h-11 rounded-2xl border ${
                theme === "light"
                  ? "bg-indigo-600 border-indigo-600"
                  : "bg-white/5 border-white/10"
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Sun size={16} />
                {t.light}
              </div>
            </button>

          </div>
        </div>

        {/* LANGUAGE */}

        <div>
          <label className="block mb-2 text-sm text-slate-400">
            {t.lang}
          </label>

          <div className="grid grid-cols-2 gap-3">

            <button
              onClick={() =>
                setLanguage(
                  "ar"
                )
              }
              className={`h-11 rounded-2xl border ${
                language === "ar"
                  ? "bg-indigo-600 border-indigo-600"
                  : "bg-white/5 border-white/10"
              }`}
            >
              {t.arabic}
            </button>

            <button
              onClick={() =>
                setLanguage(
                  "en"
                )
              }
              className={`h-11 rounded-2xl border ${
                language === "en"
                  ? "bg-indigo-600 border-indigo-600"
                  : "bg-white/5 border-white/10"
              }`}
            >
              {t.english}
            </button>

          </div>
        </div>

        {/* LOGO */}

        <div>
          <label className="block mb-2 text-sm text-slate-400">
            {t.logo}
          </label>

          <label className="h-11 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center gap-2 cursor-pointer">

            <Upload size={16} />
            Upload Logo

            <input
              hidden
              type="file"
              accept="image/*"
              onChange={
                handleLogo
              }
            />

          </label>

          {logo ? (
            <img
              src={logo}
              alt="logo"
              className="w-20 h-20 rounded-2xl mt-3 object-cover"
            />
          ) : (
            <div className="w-20 h-20 rounded-2xl mt-3 bg-white/5 grid place-items-center">
              <Image size={18} />
            </div>
          )}

        </div>

        {/* ACTIONS */}

        <div className="grid sm:grid-cols-2 gap-3">

          <button
            onClick={
              saveSettings
            }
            className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-semibold flex items-center justify-center gap-2"
          >
            <Save size={16} />

            {saving
              ? "..."
              : t.save}
          </button>

          <button
            onClick={
              resetSettings
            }
            className="h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center gap-2"
          >
            <RotateCcw size={16} />
            {t.reset}
          </button>

        </div>

        {saved && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 text-sm flex items-center gap-2 text-emerald-400">
            <CheckCircle2 size={16} />
            {t.done}
          </div>
        )}

      </div>
    </div>
  );
}