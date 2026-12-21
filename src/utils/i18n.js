export const SUPPORTED_LANGUAGES = ["ar", "en"];

export const MESSAGES = {
  ar: {
    "palette.label": "لوحة الألوان",
    "palette.description": "اختر نمط ألوان الواجهة (يتوافق مع الوضعين الفاتح والداكن ويُحفظ تلقائيًا).",
    "palette.default": "افتراضي",
    "palette.pastel": "باستيل",
    "palette.ocean": "محيطي",
    "palette.sage": "هادئ",
    "palette.mono": "أحادي",
    "dashboard.eyebrow": "نظرة عامة",
    "dashboard.title": "لوحة التحكم",
    "dashboard.filterStatus": "تصفية حالة المخزون",
    "dashboard.filterAll": "الكل",
    "dashboard.zeroStock": "نفد المخزون",
    "dashboard.lowStock": "مخزون منخفض",
    "dashboard.overstock": "مخزون زائد",
    "dashboard.slowMoving": "بطيء الحركة",
    "settings.appearance": "المظهر ولوحة الألوان"
  },
  en: {
    "palette.label": "Color palette",
    "palette.description": "Choose the interface color palette (works in light and dark modes and persists automatically).",
    "palette.default": "Default",
    "palette.pastel": "Pastel",
    "palette.ocean": "Ocean",
    "palette.sage": "Sage",
    "palette.mono": "Mono",
    "dashboard.eyebrow": "Overview",
    "dashboard.title": "Dashboard",
    "dashboard.filterStatus": "Filter inventory status",
    "dashboard.filterAll": "All",
    "dashboard.zeroStock": "Zero stock",
    "dashboard.lowStock": "Low stock",
    "dashboard.overstock": "Overstock",
    "dashboard.slowMoving": "Slow moving",
    "settings.appearance": "Appearance & palette"
  }
};

export function normalizeLanguage(language) {
  return language === "en" ? "en" : "ar";
}

export function getDirection(language) {
  return normalizeLanguage(language) === "ar" ? "rtl" : "ltr";
}

export function t(language, key, fallback) {
  const lang = normalizeLanguage(language);
  return MESSAGES[lang]?.[key] ?? MESSAGES.en?.[key] ?? fallback ?? key;
}
