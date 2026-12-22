import {
  useEffect,
  useState
} from "react";

import {
  Save,
  Building2,
  Upload,
  RotateCcw,
  CheckCircle2,
  Image,
  ExternalLink
} from "lucide-react";

import api from "../api";
import { APP_VERSION } from "../utils/appVersion";
import { logoOrDefault } from "../utils/branding";
import { PALETTES, applyPalette, readPalette } from "../utils/theme";
import { t as translate } from "../utils/i18n";
import PageHeader from "./ui/PageHeader";

const DEFAULTS = {
  company_name:
    "Magic Eye Store",
  logo: "",
  phone: "",
  address: "",
};

export default function SettingsPage({
  language = "ar",
  user = null
}) {
  const [palette, setPalette] = useState(() => readPalette(user?.id));

  useEffect(() => {
    setPalette(readPalette(user?.id));
  }, [user?.id]);

  function handlePaletteChange(nextPalette) {
    setPalette(applyPalette(nextPalette, user?.id));
  }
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
        delete data.theme;
        delete data.language;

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
      address: address.trim()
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
      !["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp", "image/x-icon"].includes(
        String(file.type || "").toLowerCase()
      )
    ) {
      alert(
        "Image only (PNG, JPG, GIF, WebP)"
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
          logoOrDefault(reader.result)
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
        description={language === "ar" ? "إدارة هوية المتجر وإعدادات النظام" : "Manage store identity and system settings"}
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
              className="absolute start-3 top-3.5 text-slate-400"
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
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 ps-10 pe-4"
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
        {/* LOGO */}

        <div>
          <label className="block mb-2 text-sm text-slate-400">
            {t.logo}
          </label>

          <div className="flex items-center gap-4">
            <img
              src={logoOrDefault(logo || "")}
              alt={logo ? "logo" : "Magic Eye default logo"}
              className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-white/10"
            />

            <label className="h-11 px-5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 inline-flex items-center justify-center gap-2 cursor-pointer text-sm font-medium shrink-0">
              <Upload size={16} />
              <span>{language === "ar" ? "رفع الشعار" : "Upload Logo"}</span>
              <input
                hidden
                type="file"
                accept="image/*"
                onChange={handleLogo}
              />
            </label>
          </div>

        </div>

        {/* ACTIONS */}

        <div className="flex flex-wrap items-center gap-3">

          <button
            type="button"
            onClick={
              saveSettings
            }
            className="h-11 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
          >
            <Save size={16} />

            {saving
              ? "..."
              : t.save}
          </button>

          <button
            type="button"
            onClick={
              resetSettings
            }
            className="h-11 px-5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 font-medium flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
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

      <section className="app-surface app-section" aria-labelledby="app-appearance-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="app-appearance-title" className="app-section-title">
              {translate(language, "settings.appearance")}
            </h2>
            <p className="app-section-description">
              {translate(language, "palette.description")}
            </p>
          </div>
          <div
            className="cb-palette-bar"
            role="group"
            aria-label={translate(language, "palette.label")}
          >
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
        </div>
      </section>

      <section className="app-surface app-section" aria-labelledby="app-about-title">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-400">{t.about}</p>
            <h2 id="app-about-title" className="mt-1 text-lg font-semibold">Magic Eye ERP <span className="text-sm font-normal text-slate-400">{APP_VERSION}</span></h2>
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
