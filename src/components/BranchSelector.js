import {
  Building2,
  ChevronDown
} from "lucide-react";

import { clean } from "../utils/strings";

export default function BranchSelector({
  branches = [],
  value,
  onChange,
  disabled = false,
  language = "en"
}) {
  const safeBranches = Array.isArray(branches)
    ? branches.filter((branch) =>
        Number.isSafeInteger(Number(branch?.id)) &&
        Number(branch.id) > 0 &&
        Number(branch.is_active) === 1
      )
    : [];

  const selectedValue = value === null || value === undefined
    ? ""
    : String(value);

  return (
    <div className="relative min-w-[165px]">
      <Building2
        size={15}
        className="absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-[2]"
      />

      <ChevronDown
        size={15}
        className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-[2]"
      />

      <select
        aria-label={language === "ar" ? "الفرع النشط" : "Active branch"}
        value={selectedValue}
        disabled={disabled || safeBranches.length === 0}
        onChange={(event) => {
          const nextId = Number(event.target.value);
          if (Number.isSafeInteger(nextId) && nextId > 0) {
            onChange?.(nextId);
          }
        }}
        className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 ps-8 pe-8 outline-none appearance-none text-sm transition hover:border-indigo-400/40 focus:border-indigo-500 disabled:opacity-70 disabled:cursor-not-allowed"
      >
        {safeBranches.map((branch) => (
          <option key={branch.id} value={String(branch.id)}>
            {clean(branch.name) || clean(branch.code) || ("Branch " + branch.id)}
          </option>
        ))}
      </select>
    </div>
  );
}
