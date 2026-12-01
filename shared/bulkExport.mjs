const FORMULA_PREFIX = /^\s*[=+\-@]/;

function csvCell(value) {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = typeof value === "string" && FORMULA_PREFIX.test(raw)
    ? "'" + raw
    : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function getSelectedRows(rows, selectedIds) {
  if (!Array.isArray(rows) || !Array.isArray(selectedIds) || selectedIds.length === 0) {
    return [];
  }
  const selected = new Set(selectedIds.map((id) => String(id)));
  return rows.filter((row) =>
    row?.id !== null &&
    row?.id !== undefined &&
    selected.has(String(row.id))
  );
}

export function buildCsvContent(rows, columns) {
  if (!Array.isArray(rows) || !Array.isArray(columns) || columns.length === 0) {
    return "";
  }
  const header = columns.map((column) => csvCell(column.label)).join(",");
  const body = rows.map((row) =>
    columns.map((column) => csvCell(row?.[column.key])).join(",")
  );
  return [header, ...body].join("\r\n");
}
