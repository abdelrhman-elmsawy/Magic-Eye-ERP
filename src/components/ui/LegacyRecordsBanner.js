import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ArrowRight } from "lucide-react";

import api from "../../api";
import { canAccess, ownerRoleIds } from "../../utils/permissions";

export default function LegacyRecordsBanner({ user, branchId = null, tableFilter = null }) {
  const navigate = useNavigate();
  const role = String(user?.role || "").trim().toLowerCase();
  const isOwner = ownerRoleIds.includes(role) && canAccess(role, "branches");
  const isArabic = typeof document !== "undefined" && document.documentElement.dir === "rtl";

  const [counts, setCounts] = useState(null);

  useEffect(() => {
    if (!isOwner) {
      setCounts(null);
      return;
    }

    const controller = new AbortController();
    api
      .get("/branches/legacy/summary", { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        const rows = Array.isArray(response?.data?.data) ? response.data.data : [];
        const total = rows.reduce((sum, row) => sum + Number(row?.unassigned || 0), 0);
        const filtered = tableFilter
          ? Number(rows.find((row) => row?.table === tableFilter)?.unassigned || 0)
          : total;
        setCounts({ total, filtered });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCounts(null);
      });

    return () => controller.abort();
  }, [isOwner, branchId, tableFilter]);

  if (!isOwner || !counts || counts.filtered <= 0) return null;

  const isSingle = counts.filtered === 1;
  const title = isArabic
    ? tableFilter === "products"
      ? `يوجد ${counts.filtered} منتج غير مرتبط بفرع`
      : `توجد ${counts.filtered} سجلات غير مرتبطة بفرع`
    : tableFilter === "products"
      ? `${counts.filtered} ${isSingle ? "product is" : "products are"} not assigned to a branch`
      : `${counts.filtered} unassigned legacy ${isSingle ? "record needs" : "records need"} branch review`;

  const description = isArabic
    ? "راجع هذه السجلات وأسندها للفرع الصحيح من صفحة الفروع ← مراجعة السجلات القديمة."
    : "Review and assign these records from Branches → Legacy record review.";

  const buttonLabel = isArabic ? "مراجعة السجلات" : "Review records";
  const ArrowIcon = isArabic ? ArrowLeft : ArrowRight;

  return (
    <div
      role="status"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-500">
          <AlertTriangle size={16} />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-amber-700 dark:text-amber-300">{title}</div>
          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{description}</div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => navigate("/branches")}
        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/25 transition shrink-0 whitespace-nowrap"
      >
        <span>{buttonLabel}</span>
        <ArrowIcon size={14} />
      </button>
    </div>
  );
}
