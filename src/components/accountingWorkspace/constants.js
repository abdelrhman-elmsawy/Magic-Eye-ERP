export const ACCOUNT_TYPES = [
  { value: "asset", ar: "أصل", en: "Asset" },
  { value: "liability", ar: "التزام", en: "Liability" },
  { value: "equity", ar: "حقوق ملكية", en: "Equity" },
  { value: "revenue", ar: "إيراد", en: "Revenue" },
  { value: "expense", ar: "مصروف", en: "Expense" }
];

export function emptyLine() {
  return { account_id: "", debit: "", credit: "", line_memo: "" };
}

export function computeJournalTotals(lines = []) {
  let debit = 0;
  let credit = 0;
  lines.forEach((line) => {
    const d = Number(line.debit || 0);
    const c = Number(line.credit || 0);
    if (Number.isFinite(d) && d > 0) debit += d;
    if (Number.isFinite(c) && c > 0) credit += c;
  });
  const dCents = Math.round(debit * 100);
  const cCents = Math.round(credit * 100);
  return { debit, credit, balanced: dCents > 0 && dCents === cCents };
}
