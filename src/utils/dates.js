
// Centralized formatter for consistent date formatting
const dateFormatter =
  new Intl.DateTimeFormat(
    "en-US",
    {
      dateStyle: "medium",
      timeStyle: "short"
    }
  );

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

  return dateFormatter.format(
    date
  );
}
