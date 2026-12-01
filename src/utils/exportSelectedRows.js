import { buildCsvContent } from "../../shared/bulkExport.mjs";

export function exportRowsToCsv(filename, rows, columns) {
  if (
    !Array.isArray(rows) ||
    rows.length === 0 ||
    typeof document === "undefined" ||
    typeof window === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const csv = buildCsvContent(rows, columns);
  if (!csv) return false;

  const blob = new Blob(["\uFEFF", csv], {
    type: "text/csv;charset=utf-8;"
  });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return true;
}
