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
  Image,
  ExternalLink
} from "lucide-react";

import api from "../api";
import { logoOrDefault } from "../utils/branding";
import PageHeader from "./ui/PageHeader";

const DEFAULTS = {
  company_name:
    "Magic Eye Store",
  logo: "",
  phone: "",
  address: "",
  theme: "dark",
  language: "ar"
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
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  const [saving, setSaving] =
    useState(false);

  const [saved, setSaved] =
    useState(false);

  /* =========================
     LOAD
  ========================= */

  useEffect(() => {
    let active = true;
    let cached = {};

    try {
      const raw =
        localStorage.getItem(
          "app_settings"
        );

      cached = raw ? JSON.parse(raw) : {};
    } catch {}

    const applySettings = (data = {}) => {
      if (!active) return;
      setCompanyName(data.company_name || DEFAULTS.company_name);
      setLogo(data.logo || "");
      setPhone(data.phone || "");
      setAddress(data.address || "");
    };

    applySettings(cached);

    api.get("/system/settings")
      .then((response) => {
        const remote = response?.data?.data || {};
        const data = {
          ...cached,
          ...remote,
          company_name:
            remote.company_name && remote.company_name !== DEFAULTS.company_name
              ? remote.company_name
              : cached.company_name || remote.company_name || DEFAULTS.company_name,
          logo: remote.logo || cached.logo || "",
          phone: remote.phone || cached.phone || "",
          address: remote.address || cached.address || ""
        };

        applySettings(data);
        localStorage.setItem("app_settings", JSON.stringify(data));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  /* =========================
     SAVE
  ========================= */

  async function saveSettings() {
    setSaving(true);

    const payload = {
      company_name:
        companyName.trim() ||
        DEFAULTS.company_name,
      logo,
      phone: phone.trim(),
      address: address.trim(),
      theme,
      language
    };

    try {
      await api.put("/system/settings", payload);
      localStorage.setItem("app_settings", JSON.stringify(payload));
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch {
      return;
    } finally {
      setSaving(false);
    }
  }

  /* =========================
     RESET
  ========================= */

  async function resetSettings() {
    const ok =
      window.confirm(
        "Reset all settings?"
      );

    if (!ok) return;

    setSaving(true);

    try {
      await api.post("/system/reset-settings");
    } catch {
      setSaving(false);
      return;
    }

    localStorage.removeItem("app_settings");

    setCompanyName(
      DEFAULTS.company_name
    );

    setLogo("");
    setPhone("");
    setAddress("");

    setTheme(
      DEFAULTS.theme
    );

    setLanguage(
      DEFAULTS.language
    );

    setSaving(false);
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
          phone: "هاتف المحل",
          address: "عنوان المحل",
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
            "تم الحفظ",
          about: "حول البرنامج",
          publisher: "الناشر والمطور",
          rights: "جميع الحقوق محفوظة",
          portfolio: "زيارة البورتفوليو"
        }
      : {
          title:
            "Settings",
          company:
            "Company Name",
          phone: "Business Phone",
          address: "Store Address",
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
            "Saved Successfully",
          about: "About this app",
          publisher: "Publisher & Developer",
          rights: "All rights reserved",
          portfolio: "Visit portfolio"
        };

  return (
    <div className="app-page">

      <PageHeader
        title={t.title}
        description={language === "ar" ? "إدارة هوية المتجر وتفضيلاته" : "Manage your store identity and preferences"}
      />

      <div className="app-surface app-section space-y-6">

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

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block mb-2 text-sm text-slate-400">{t.phone}</label>
            <input dir="auto" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 px-4" />
          </div>
          <div>
            <label className="block mb-2 text-sm text-slate-400">{t.address}</label>
            <input dir="auto" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 px-4" />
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
              src={logoOrDefault(logo)}
              alt="logo"
              className="w-20 h-20 rounded-2xl mt-3 object-cover"
            />
          ) : (
            <img
              src={logoOrDefault("")}
              alt="Magic Eye default logo"
              className="w-20 h-20 rounded-2xl mt-3 object-cover"
            />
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

      <section className="app-surface app-section" aria-labelledby="app-about-title">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-400">{t.about}</p>
            <h2 id="app-about-title" className="mt-1 text-lg font-semibold">Magic Eye ERP <span className="text-sm font-normal text-slate-400">5.0.3</span></h2>
            <p className="mt-2 text-sm text-slate-300">{t.publisher}: <span className="font-medium text-white">Abdelrhman Elmsawy</span></p>
            <p className="mt-1 text-xs text-slate-400">© 2026 Abdelrhman Elmsawy · {t.rights}</p>
          </div>
          <a
            href="https://abdelrhman-elmsawy.github.io/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 text-sm font-medium transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            {t.portfolio}
            <ExternalLink size={15} aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
}
