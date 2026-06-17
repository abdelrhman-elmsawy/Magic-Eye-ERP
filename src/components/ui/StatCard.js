import React, { memo } from "react";

const StatCard = memo(function StatCard({
  title,
  value,
  icon,
  sub, // Optional subtitle/extra text
  color // Optional color for icon background
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-400">
            {title}
          </p>
          <h3 className="text-2xl font-bold mt-2">
            {value}
          </h3>
          {sub && (
            <p className="text-xs text-slate-500 mt-2">
              {sub}
            </p>
          )}
        </div>

        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center"
          style={{ background: color || "#6366f120" }} // Default indigo-600/20 if no color provided
        >
          {icon}
        </div>
      </div>
    </div>
  );
});

export default StatCard;
