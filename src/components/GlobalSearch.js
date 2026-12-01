import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, LoaderCircle, Search, X } from "lucide-react";
import api from "../api";

const SEARCH_SECTIONS = [
  {
    key: "products",
    route: "products",
    label: "Products",
    labelAr: "المنتجات",
    getTitle: (item) => item.name || "Product",
    getDetail: (item) => item.barcode ? `Barcode: ${item.barcode}` : `Quantity: ${item.quantity ?? 0}`
  },
  {
    key: "customers",
    route: "customers",
    label: "Customers",
    labelAr: "العملاء",
    getTitle: (item) => item.name || "Customer",
    getDetail: (item) => item.phone || ""
  },
  {
    key: "suppliers",
    route: "suppliers",
    label: "Suppliers",
    labelAr: "الموردون",
    getTitle: (item) => item.name || "Supplier",
    getDetail: (item) => item.company || item.phone || ""
  },
  {
    key: "sales",
    route: "sales",
    label: "Sales",
    labelAr: "المبيعات",
    getTitle: (item) => item.product_name || `Sale #${item.id}`,
    getDetail: (item) => item.customer_name || ""
  },
  {
    key: "purchases",
    route: "purchases",
    label: "Purchases",
    labelAr: "المشتريات",
    getTitle: (item) => item.product_name || `Purchase #${item.id}`,
    getDetail: (item) => item.supplier_name || ""
  },
  {
    key: "installments",
    route: "installments",
    label: "Installments",
    labelAr: "الأقساط",
    getTitle: (item) => item.customer_name || "Installment",
    getDetail: (item) => item.product_name || ""
  }
];

function normalizeResults(data) {
  return SEARCH_SECTIONS.flatMap((section) => {
    const rows = Array.isArray(data?.[section.key]) ? data[section.key] : [];
    return rows.map((item) => ({
      id: `${section.key}:${item.id}`,
      entityId: item.id,
      type: section.key,
      route: section.route,
      title: section.getTitle(item),
      detail: section.getDetail(item),
      label: section.label,
      labelAr: section.labelAr
    }));
  });
}

export default function GlobalSearch({ language = "en", onSelect }) {
  const [query, setQuery] = useState("");
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const isArabic = language === "ar";

  const results = useMemo(() => normalizeResults(data), [data]);

  useEffect(() => {
    const keyword = query.trim();
    if (keyword.length < 2) {
      setData({});
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const response = await api.get(
          `/search/all/${encodeURIComponent(keyword)}`,
          {
            params: { limit: 6 },
            signal: controller.signal
          }
        );
        if (active) setData(response?.data?.data || {});
      } catch (error) {
        if (active && error?.code !== "ERR_CANCELED") setData({});
      } finally {
        if (active) setLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      }

      if (event.key === "Escape") {
        setOpen(false);
        setActiveIndex(0);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleShortcut);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleShortcut);
    };
  }, []);

  function selectResult(result) {
    if (!result) return;
    onSelect?.(result.route, query.trim(), result.entityId);
    setQuery("");
    setData({});
    setOpen(false);
    inputRef.current?.blur();
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowDown" && results.length) {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % results.length);
    } else if (event.key === "ArrowUp" && results.length) {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + results.length) % results.length);
    } else if (event.key === "Enter" && results.length) {
      event.preventDefault();
      selectResult(results[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative min-w-0">
      <div className="relative">
        <Search size={16} className={`absolute ${isArabic ? "right-3" : "left-3"} top-3.5 text-slate-400 pointer-events-none`} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={isArabic ? "ابحث في المنتجات والعملاء والمبيعات..." : "Search products, customers, sales..."}
          aria-label={isArabic ? "بحث شامل" : "Global search"}
          aria-autocomplete="list"
          aria-controls="global-search-results"
          aria-expanded={open && query.trim().length >= 2}
          aria-haspopup="listbox"
          aria-activedescendant={results[activeIndex]?.id}
          role="combobox"
          autoComplete="off"
          className={`w-full h-11 rounded-2xl bg-slate-900 border border-white/10 focus:outline-none focus:ring-2 focus:ring-indigo-500/60 ${isArabic ? "pr-10 pl-4 text-right" : "pl-10 pr-10 text-left"}`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setData({});
              setOpen(true);
              inputRef.current?.focus();
            }}
            aria-label={isArabic ? "مسح البحث" : "Clear search"}
            className={`absolute ${isArabic ? "left-3" : "right-3"} top-3 text-slate-400 hover:text-white`}
          >
            <X size={15} />
          </button>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div
          id="global-search-results"
          role="listbox"
          aria-label={isArabic ? "نتائج البحث" : "Search results"}
          className="absolute z-[80] top-12 left-0 right-0 max-h-[min(70vh,440px)] overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-2 shadow-2xl"
        >
          {loading ? (
            <div className="flex items-center justify-center gap-2 px-3 py-6 text-sm text-slate-400">
              <LoaderCircle size={16} className="animate-spin" />
              {isArabic ? "جارٍ البحث..." : "Searching..."}
            </div>
          ) : results.length ? (
            <div className="space-y-1">
              {results.map((result, index) => (
                <button
                  key={result.id}
                  id={result.id}
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectResult(result)}
                  style={{ textAlign: isArabic ? "right" : "left" }}
                  className={`w-full rounded-xl px-3 py-2.5 flex items-center gap-3 transition ${index === activeIndex ? "bg-indigo-600/20" : "hover:bg-white/5"}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate">{result.title}</span>
                      <span className="shrink-0 rounded-lg bg-white/5 px-2 py-1 text-[10px] text-slate-400">
                        {isArabic ? result.labelAr : result.label}
                      </span>
                    </span>
                    {result.detail && (
                      <span className="block mt-1 text-xs text-slate-400 truncate">{result.detail}</span>
                    )}
                  </span>
                  <ChevronRight size={15} className={`shrink-0 text-slate-500 ${isArabic ? "-scale-x-100" : ""}`} />
                </button>
              ))}
            </div>
          ) : (
            <div className="px-3 py-6 text-center">
              <p className="text-sm text-slate-300">{isArabic ? "لا توجد نتائج" : "No results found"}</p>
              <p className="mt-1 text-xs text-slate-500">{isArabic ? "جرّب كلمة بحث أخرى" : "Try another search term"}</p>
            </div>
          )}
          <div className="mt-2 border-t border-white/10 px-3 pt-2 text-[10px] text-slate-500 flex items-center justify-between">
            <span>{isArabic ? "استخدم الأسهم للتنقل و Enter للفتح" : "Use arrows to navigate · Enter to open"}</span>
            <span>Esc</span>
          </div>
        </div>
      )}

      <div className="mt-1 hidden xl:flex items-center justify-center gap-1 text-[10px] text-slate-500">
        <kbd className="rounded border border-white/10 px-1.5 py-0.5">{isArabic ? "Ctrl/Cmd" : "Ctrl / Cmd"}</kbd>
        <span>+</span>
        <kbd className="rounded border border-white/10 px-1.5 py-0.5">K</kbd>
        <span>{isArabic ? "للبحث السريع" : "to search"}</span>
      </div>
    </div>
  );
}
