export default function StatCard({
  title,
  value,
  sub,
  icon,
  color
}) {
  const accentStyle = color
    ? { color }
    : undefined;

  return (
    <section className="rounded-3xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-slate-400">{title}</p>
          <p className="mt-2 text-2xl font-bold text-white" style={accentStyle}>
            {value}
          </p>
          {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
        </div>
        {icon && (
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300"
            style={color ? { color, backgroundColor: `${color}22` } : undefined}
          >
            {icon}
          </div>
        )}
      </div>
    </section>
  );
}
