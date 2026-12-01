const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}/;
const FORMULA_PREFIX = /^\s*[=+\-@]/;

export function localDateKey(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  const raw = String(value ?? "").trim();
  if (DATE_KEY_PATTERN.test(raw)) return raw.slice(0, 10);
  if (!raw) return "";

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? "" : localDateKey(parsed);
}

export function getPresetDateRange(preset, now = new Date()) {
  const endDate = localDateKey(now);
  if (!endDate || preset === "all") return { startDate: "", endDate: "" };

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start;

  if (preset === "today") {
    start = end;
  } else if (preset === "month") {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (preset === "last7") {
    start = new Date(end);
    start.setDate(start.getDate() - 6);
  } else if (preset === "last30") {
    start = new Date(end);
    start.setDate(start.getDate() - 29);
  } else {
    return { startDate: "", endDate: "" };
  }

  return { startDate: localDateKey(start), endDate };
}

export function filterRowsByDateRange(rows, startDate, endDate, dateKey = "created_at") {
  if (!Array.isArray(rows)) return [];
  if (!startDate && !endDate) return rows;
  if (startDate && endDate && startDate > endDate) return [];

  return rows.filter((row) => {
    const key = localDateKey(row?.[dateKey]);
    if (!key) return false;
    return (!startDate || key >= startDate) && (!endDate || key <= endDate);
  });
}

export function buildDailySalesTrend(rows, days = 7, now = new Date()) {
  const count = Math.max(1, Math.min(90, Math.floor(Number(days) || 7)));
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const totals = new Map();

  for (const row of Array.isArray(rows) ? rows : []) {
    const key = localDateKey(row?.created_at);
    if (!key) continue;
    totals.set(key, (totals.get(key) || 0) + (Number(row?.total) || 0));
  }

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(end);
    date.setDate(end.getDate() - (count - index - 1));
    const key = localDateKey(date);
    return { date: key, total: totals.get(key) || 0 };
  });
}

function csvCell(value) {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = typeof value === "string" && FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildReportCsv(rows, canViewFinancialDetails) {
  const columns = canViewFinancialDetails
    ? [
        { key: "product_name", label: "Product" },
        { key: "quantity", label: "Qty" },
        { key: "total", label: "Total" },
        { key: "profit", label: "Profit" }
      ]
    : [
        { key: "product_name", label: "Product" },
        { key: "quantity", label: "Qty" },
        { key: "total", label: "Total" }
      ];

  const header = columns.map((column) => csvCell(column.label)).join(",");
  const body = (Array.isArray(rows) ? rows : []).map((row) =>
    columns.map((column) => csvCell(row?.[column.key])).join(",")
  );

  return [header, ...body].join("\r\n");
}
