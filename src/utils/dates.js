
// Centralized formatter for consistent date formatting
export function todayDate() {
  const now = new Date();

  const year = now.getFullYear();

  const month = String(
    now.getMonth() + 1
  ).padStart(2, "0");

  const day = String(
    now.getDate()
  ).padStart(2, "0");

  return {
    today: `${year}-${month}-${day}`,
    month: `${year}-${month}`
  };
}


export function formatDate(v) {
  if (!v) {
    return "-";
  }

  const date = new Date(v);

  if (
    isNaN(date.getTime())
  ) {
    return "-";
  }

  const locale = document.documentElement.lang === "ar" ? "ar-EG" : "en-US";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}
