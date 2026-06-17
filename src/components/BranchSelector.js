import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Building2,
  ChevronDown
} from "lucide-react";

import { clean } from "../utils/strings"; // Import clean utility

/* =====================================
   CONFIG
===================================== */

const STORAGE_KEY =
  "selected_branch";

/* =====================================
   COMPONENT
===================================== */

export default function BranchSelector({
  branches = [],
  onChange
}) {
  const safeBranches =
    useMemo(() => {
      if (
        Array.isArray(
          branches
        ) &&
        branches.length
      ) {
        return branches.map(
          (
            item
          ) =>
            clean(
              typeof item ===
              "string"
                ? item
                : item?.name ||
                  item?.title ||
                  item?.label ||
                  "Branch"
            )
        );
      }

      return [
        "Main Branch"
      ];
    }, [branches]);

  const [branch, setBranch] =
    useState(
      () => {
        try {
          return (
            localStorage.getItem(
              STORAGE_KEY
            ) ||
            safeBranches[0]
          );
        } catch {
          return safeBranches[0];
        }
      }
    );

  /* =====================================
     FIX INVALID SAVED VALUE
  ===================================== */

  useEffect(() => {
    if (
      !safeBranches.includes(
        branch
      )
    ) {
      setBranch(
        safeBranches[0]
      );
    }
  }, [
    branch,
    safeBranches
  ]);

  /* =====================================
     SAVE + EMIT
  ===================================== */

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        branch
      );
    } catch {}

    onChange?.(
      branch
    );
  }, [
    branch,
    onChange
  ]);

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="relative min-w-[210px]">
      <Building2
        size={16}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-[2]"
      />

      <ChevronDown
        size={16}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none z-[2]"
      />

      <select
        value={branch}
        onChange={(e) =>
          setBranch(
            e.target
              .value
          )
        }
        className="w-full h-11 rounded-2xl bg-slate-900 border border-white/10 pl-10 pr-10 outline-none appearance-none cursor-pointer text-sm hover:border-indigo-400/40 focus:border-indigo-500 transition"
      >
        {safeBranches.map(
          (
            item
          ) => (
            <option
              key={item}
              value={
                item
              }
            >
              {item}
            </option>
          )
        )}
      </select>
    </div>
  );
}
