import { useEffect, useState } from "react";
import { BookmarkPlus, X } from "lucide-react";
import {
  getSavedSearchStorageKey,
  parseSavedSearches,
  saveSavedSearch,
  removeSavedSearch,
  MAX_SAVED_SEARCHES,
  MAX_SAVED_SEARCH_NAME,
  MAX_SAVED_SEARCH_QUERY
} from "../../shared/savedSearches.mjs";

function readSavedSearches(storageKey) {
  if (!storageKey || typeof window === "undefined") return [];

  try {
    return parseSavedSearches(window.localStorage.getItem(storageKey) || "[]");
  } catch {
    return [];
  }
}

function createSavedSearchId() {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {}

  return `saved_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function SavedSearches({
  module,
  userId,
  branchId,
  query = "",
  onApply,
  className = ""
}) {
  const storageKey = getSavedSearchStorageKey({ module, userId, branchId });
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const queryText = String(query || "").trim();

  const [savedState, setSavedState] = useState(() => ({
    key: storageKey,
    items: readSavedSearches(storageKey)
  }));
  const [editorOpen, setEditorOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const saved = savedState.key === storageKey ? savedState.items : [];

  useEffect(() => {
    setSavedState({
      key: storageKey,
      items: readSavedSearches(storageKey)
    });
    setEditorOpen(false);
    setName("");
    setError("");
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || savedState.key !== storageKey || typeof window === "undefined") return;

    try {
      if (savedState.items.length) {
        window.localStorage.setItem(storageKey, JSON.stringify(savedState.items));
      } else {
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      setError(
        isArabic
          ? "تعذر حفظ عمليات البحث على هذا الجهاز"
          : "Saved searches could not be stored on this device"
      );
    }
  }, [isArabic, savedState, storageKey]);

  if (!storageKey) return null;
  if (!queryText && saved.length === 0 && !editorOpen) return null;

  function applySavedSearch(item) {
    onApply?.(item.query);
  }

  function handleSave(event) {
    event.preventDefault();
    const cleanName = name.trim();

    if (!queryText) {
      setError(isArabic ? "اكتب كلمة بحث أولاً" : "Enter a search term first");
      return;
    }
    if (!cleanName) {
      setError(isArabic ? "اكتب اسماً لعملية البحث" : "Enter a name for this search");
      return;
    }
    if (queryText.length > MAX_SAVED_SEARCH_QUERY) {
      setError(
        isArabic
          ? `لا يمكن حفظ بحث أطول من ${MAX_SAVED_SEARCH_QUERY} حرفاً`
          : `Search text must be ${MAX_SAVED_SEARCH_QUERY} characters or fewer`
      );
      return;
    }

    const isNewName = !saved.some((item) => item.name.toLowerCase() === cleanName.toLowerCase());
    if (isNewName && saved.length >= MAX_SAVED_SEARCHES) {
      setError(
        isArabic
          ? `الحد الأقصى ${MAX_SAVED_SEARCHES} عمليات بحث. احذف واحدة أولاً.`
          : `You can save up to ${MAX_SAVED_SEARCHES} searches. Delete one first.`
      );
      return;
    }

    const next = saveSavedSearch(saved, {
      id: createSavedSearchId(),
      name: cleanName,
      query: queryText
    });

    setSavedState({ key: storageKey, items: next });
    setEditorOpen(false);
    setName("");
    setError("");
  }

  function handleRemove(id) {
    setSavedState({
      key: storageKey,
      items: removeSavedSearch(saved, id)
    });
    setError("");
  }

  return (
    <div role="group" aria-label={isArabic ? "عمليات البحث المحفوظة" : "Saved searches"} className={`flex flex-wrap items-center gap-2 ${className}`}>
      {!editorOpen && queryText && (
        <button
          type="button"
          onClick={() => {
            setEditorOpen(true);
            setName("");
            setError("");
          }}
          className="h-9 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-300 hover:bg-white/10"
        >
          <BookmarkPlus size={14} />
          {isArabic ? "حفظ البحث الحالي" : "Save current search"}
        </button>
      )}

      {editorOpen && (
        <form onSubmit={handleSave} className="flex flex-wrap items-center gap-2">
          <input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_SAVED_SEARCH_NAME}
            aria-label={isArabic ? "اسم البحث المحفوظ" : "Saved search name"}
            placeholder={isArabic ? "اسم البحث" : "Search name"}
            className="h-9 w-44 rounded-xl border border-white/10 bg-slate-900 px-3 text-xs outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={!queryText || !name.trim()}
            className="h-9 rounded-xl bg-indigo-600 px-3 text-xs font-semibold disabled:opacity-50"
          >
            {isArabic ? "حفظ" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditorOpen(false);
              setName("");
              setError("");
            }}
            className="h-9 rounded-xl border border-white/10 px-3 text-xs text-slate-300 hover:bg-white/5"
          >
            {isArabic ? "إلغاء" : "Cancel"}
          </button>
        </form>
      )}

      {saved.map((item) => (
        <span key={item.id} className="inline-flex max-w-full items-center gap-1 rounded-xl border border-indigo-400/20 bg-indigo-500/10 pl-1 pr-1">
          <button
            type="button"
            onClick={() => applySavedSearch(item)}
            aria-pressed={queryText === item.query}
            title={item.query}
            className={`max-w-48 truncate rounded-lg px-2 py-1.5 text-xs hover:bg-indigo-500/10 ${queryText === item.query ? "font-semibold text-indigo-200" : "text-slate-300"}`}
          >
            {item.name}
          </button>
          <button
            type="button"
            onClick={() => handleRemove(item.id)}
            aria-label={isArabic ? `حذف البحث ${item.name}` : `Delete saved search ${item.name}`}
            title={isArabic ? "حذف البحث المحفوظ" : "Delete saved search"}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X size={12} />
          </button>
        </span>
      ))}

      {error && (
        <span role="alert" className="w-full text-xs text-amber-300">
          {error}
        </span>
      )}
    </div>
  );
}
