export default function BulkSelectionToolbar({
  selectedCount,
  visibleCount,
  allVisibleSelected,
  onToggleVisible,
  onExport,
  onClear
}) {
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  if (visibleCount === 0 && selectedCount === 0) return null;

  return (
    <div
      role="group"
      aria-label={isArabic ? "إجراءات التحديد الجماعي" : "Bulk selection actions"}
      className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3"
    >
      <label className="inline-flex items-center gap-2 text-sm text-slate-300">
        <input
          type="checkbox"
          checked={allVisibleSelected}
          disabled={visibleCount === 0}
          onChange={onToggleVisible}
          aria-label={isArabic ? "تحديد كل سجلات الصفحة الحالية" : "Select all rows on this page"}
        />
        {isArabic ? `تحديد عناصر الصفحة الحالية (${visibleCount})` : `Select current page (${visibleCount})`}
      </label>
      <span className="text-sm text-slate-400" aria-live="polite">
        {isArabic ? `${selectedCount} محدد` : `${selectedCount} selected`}
      </span>
      <div className="flex flex-wrap gap-2 sm:ml-auto">
        <button
          type="button"
          onClick={onExport}
          disabled={selectedCount === 0}
          className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-semibold hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isArabic ? "تصدير المحدد إلى CSV" : "Export selected CSV"}
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={selectedCount === 0}
          className="h-10 rounded-xl bg-white/10 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isArabic ? "مسح التحديد" : "Clear selection"}
        </button>
      </div>
    </div>
  );
}
