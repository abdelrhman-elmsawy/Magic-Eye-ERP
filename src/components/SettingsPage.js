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
  ExternalLink,
  HardDriveDownload,
  RefreshCw,
  ShieldAlert,
  Lock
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
  currency: "EGP",
  printer_width: "80mm"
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
  const [currency, setCurrency] = useState(DEFAULTS.currency);
  const [printerWidth, setPrinterWidth] = useState(DEFAULTS.printer_width);

  const [backups, setBackups] = useState([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState("");
  const [restoreTarget, setRestoreTarget] = useState("");
  const [restorePassword, setRestorePassword] = useState("");

  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [resetCompanyConfirm, setResetCompanyConfirm] = useState("");
  const [resetPhrase, setResetPhrase] = useState("");
  const [resetNotice, setResetNotice] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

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
      setCurrency(data.currency || DEFAULTS.currency);
      setPrinterWidth(data.printer_width || DEFAULTS.printer_width);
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
          address: remote.address || cached.address || "",
          currency: remote.currency || cached.currency || DEFAULTS.currency,
          printer_width: remote.printer_width || cached.printer_width || DEFAULTS.printer_width
        };
        delete data.theme;
        delete data.language;

        applySettings(data);
        localStorage.setItem("app_settings", JSON.stringify(data));
      })
      .catch(() => {});

    api.get("/system/backups")
      .then((response) => {
        if (active && Array.isArray(response?.data?.data)) {
          setBackups(response.data.data);
        }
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
      currency: currency.trim() || DEFAULTS.currency,
      printer_width: printerWidth || DEFAULTS.printer_width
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
    setCurrency(DEFAULTS.currency);
    setPrinterWidth(DEFAULTS.printer_width);

    setSaving(false);
  }

  async function refreshBackups() {
    try {
      const res = await api.get("/system/backups");
      if (Array.isArray(res?.data?.data)) setBackups(res.data.data);
    } catch {}
  }

  async function handleCreateBackup() {
    setBackupBusy(true);
    setBackupNotice("");
    try {
      const res = await api.post("/system/backup");
      await refreshBackups();
      setBackupNotice(
        language === "ar"
          ? `تم إنشاء نسخة احتياطية بنجاح: ${res?.data?.file || ""}`
          : `Backup created: ${res?.data?.file || ""}`
      );
    } catch (err) {
      setBackupNotice(err?.response?.data?.message || (language === "ar" ? "فشل إنشاء النسخة الاحتياطية" : "Backup failed"));
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleDownloadBackup(name) {
    try {
      const res = await api.get(`/system/backups/${encodeURIComponent(name)}/download`, {
        responseType: "blob"
      });
      const url = window.URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {}
  }

  async function handleStageRestore(e) {
    e.preventDefault();
    if (!restoreTarget || !restorePassword) return;
    setBackupBusy(true);
    setBackupNotice("");
    try {
      const res = await api.post("/system/backups/restore", {
        filename: restoreTarget,
        password: restorePassword
      });
      setRestorePassword("");
      setRestoreTarget("");
      await refreshBackups();
      setBackupNotice(
        res?.data?.message ||
          (language === "ar"
            ? "تم التحقق من النسخة وتجهيزها للاستعادة. أعد تشغيل البرنامج لإتمام الاستعادة."
            : "Backup verified and staged. Restart Magic Eye ERP to finish restoring.")
      );
    } catch (err) {
      setBackupNotice(err?.response?.data?.message || (language === "ar" ? "فشل تجهيز الاستعادة" : "Restore failed"));
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleFactoryReset(e) {
    e.preventDefault();
    setResetBusy(true);
    setResetNotice("");
    try {
      const res = await api.post("/system/factory-reset", {
        password: resetPasswordInput,
        confirmCompanyName: resetCompanyConfirm,
        confirmPhrase: resetPhrase
      });
      setResetPasswordInput("");
      setResetCompanyConfirm("");
      setResetPhrase("");
      await refreshBackups();
      setResetNotice(
        res?.data?.message ||
          (language === "ar"
            ? "تم أخذ نسخة احتياطية أماناً وتجهيز إعادة ضبط المصنع. أعد تشغيل البرنامج للبدء من الصفر."
            : "Safety backup created and factory reset staged. Restart to launch the Setup Wizard.")
      );
    } catch (err) {
      setResetNotice(err?.response?.data?.message || (language === "ar" ? "تعذر تنفيذ إعادة الضبط" : "Factory reset failed"));
    } finally {
      setResetBusy(false);
    }
  }

  /* =========================
     LOGO
  ========================= */

  function handleLogo(e) {
    const file =
      e.target.files?.[0];

    if (!file) return;

    if (
      !["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(
        String(file.type || "").toLowerCase()
      )
    ) {
      alert(
        language === "ar"
          ? "صيغة الصورة غير مدعومة (PNG, JPG, WebP فقط)"
          : "Image only (PNG, JPG, WebP)"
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

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block mb-2 text-sm text-slate-400">
              {language === "ar" ? "العملة الأساسية" : "Currency"}
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 px-4"
            >
              {["EGP", "SAR", "AED", "USD", "EUR", "KWD", "QAR", "JOD"].map((code) => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block mb-2 text-sm text-slate-400">
              {language === "ar" ? "مقاس الطباعة" : "Printer Width"}
            </label>
            <select
              value={printerWidth}
              onChange={(e) => setPrinterWidth(e.target.value)}
              className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 px-4"
            >
              <option value="80mm">80mm</option>
              <option value="58mm">58mm</option>
              <option value="A4">A4</option>
            </select>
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

      <section className="app-surface app-section space-y-4" aria-labelledby="app-backups-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="app-backups-title" className="app-section-title">
              {language === "ar" ? "النسخ الاحتياطي والاستعادة الآمنة" : "Backups & Verified Restore"}
            </h2>
            <p className="app-section-description">
              {language === "ar"
                ? "إنشاء نسخة فورية من قاعدة البيانات وتنزيلها أو استعادتها بأمان مع نسخة أمان تلقائية."
                : "Create, download, or safely stage verified SQLite backups (including AES-256-GCM encrypted snapshots)."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={backupBusy}
              onClick={handleCreateBackup}
              className="h-10 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-60"
            >
              <HardDriveDownload size={16} />
              {language === "ar" ? "إنشاء نسخة احتياطية" : "Create Backup"}
            </button>
            <button
              type="button"
              onClick={refreshBackups}
              className="h-10 px-3 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-sm"
              aria-label={language === "ar" ? "تحديث قائمة النسخ" : "Refresh backups"}
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {backupNotice && (
          <div role="status" className="rounded-2xl border border-indigo-400/25 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200">
            {backupNotice}
          </div>
        )}

        {backups.length === 0 ? (
          <p className="text-sm text-slate-400">
            {language === "ar" ? "لا توجد نسخ احتياطية محفوظة بعد." : "No backups stored yet."}
          </p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {backups.map((item) => (
              <div
                key={item.name}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2" dir="ltr">
                  {item.encrypted && <Lock size={14} className="text-emerald-400" />}
                  <span className="font-mono text-xs">{item.name}</span>
                  <span className="text-xs text-slate-400">
                    ({Math.max(1, Math.round((item.size || 0) / 1024))} KB)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadBackup(item.name)}
                    className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-medium"
                  >
                    {language === "ar" ? "تنزيل" : "Download"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestoreTarget(item.name)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 hover:bg-amber-500/25 text-xs font-medium"
                  >
                    {language === "ar" ? "استعادة" : "Restore"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {restoreTarget && (
          <form onSubmit={handleStageRestore} className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
            <div className="text-sm font-semibold text-amber-200">
              {language === "ar"
                ? `تأكيد استعادة النسخة: ${restoreTarget}`
                : `Confirm verified restore: ${restoreTarget}`}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={restorePassword}
                onChange={(e) => setRestorePassword(e.target.value)}
                placeholder={language === "ar" ? "أدخل كلمة مرور المالك للتأكيد" : "Enter owner password"}
                className="flex-1 min-w-[200px] h-10 rounded-xl bg-slate-900 border border-white/10 px-3 text-sm"
              />
              <button
                type="submit"
                disabled={backupBusy || !restorePassword}
                className="h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold disabled:opacity-60"
              >
                {language === "ar" ? "تجهيز الاستعادة" : "Stage Restore"}
              </button>
              <button
                type="button"
                onClick={() => { setRestoreTarget(""); setRestorePassword(""); }}
                className="h-10 px-3 rounded-xl bg-white/5 border border-white/10 text-xs"
              >
                {language === "ar" ? "إلغاء" : "Cancel"}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="app-surface app-section space-y-4 border border-red-500/20" aria-labelledby="app-factory-reset-title">
        <div className="flex items-start gap-3">
          <ShieldAlert size={20} className="text-red-400 shrink-0 mt-0.5" />
          <div>
            <h2 id="app-factory-reset-title" className="app-section-title text-red-300">
              {language === "ar" ? "تصفير قاعدة البيانات (بدء شركة جديدة)" : "Factory Reset (Start Clean Workspace)"}
            </h2>
            <p className="app-section-description">
              {language === "ar"
                ? "يُنشئ نسخة احتياطية إجبارية أولاً ثم يجهّز البرنامج للبدء من الصفر تماماً عبر معالج أول تشغيل عند إعادة الفتح."
                : "Creates a mandatory safety backup first, then stages a clean-slate database for the next launch."}
            </p>
          </div>
        </div>

        {resetNotice && (
          <div role="status" className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {resetNotice}
          </div>
        )}

        <form onSubmit={handleFactoryReset} className="grid sm:grid-cols-3 gap-3">
          <input
            type="password"
            value={resetPasswordInput}
            onChange={(e) => setResetPasswordInput(e.target.value)}
            placeholder={language === "ar" ? "كلمة مرور المالك" : "Owner password"}
            className="h-10 rounded-xl bg-slate-900 border border-white/10 px-3 text-sm"
          />
          <input
            value={resetCompanyConfirm}
            onChange={(e) => setResetCompanyConfirm(e.target.value)}
            placeholder={language === "ar" ? `اكتب اسم الشركة: ${companyName}` : `Type company: ${companyName}`}
            className="h-10 rounded-xl bg-slate-900 border border-white/10 px-3 text-sm"
          />
          <input
            dir="ltr"
            value={resetPhrase}
            onChange={(e) => setResetPhrase(e.target.value)}
            placeholder="RESET_ALL_DATA"
            className="h-10 rounded-xl bg-slate-900 border border-white/10 px-3 text-sm"
          />
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={resetBusy || !resetPasswordInput || !resetCompanyConfirm || resetPhrase !== "RESET_ALL_DATA"}
              className="h-10 px-5 rounded-xl bg-red-600/80 hover:bg-red-600 text-white text-sm font-semibold disabled:opacity-40"
            >
              {language === "ar" ? "تأكيد تصفير القاعدة (مع نسخة أمان)" : "Stage Clean-Slate Reset"}
            </button>
          </div>
        </form>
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
