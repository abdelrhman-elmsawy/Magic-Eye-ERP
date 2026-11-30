export default function StatCard({
  title,
  value,
  sub,
  icon,
  color,
  className = ""
}) {
  const iconStyle = color
    ? { color, backgroundColor: `${color}20` }
    : undefined;

  return (
    <section
      className={`app-stat-card ${className}`.trim()}
      style={color ? { "--app-stat-tint": `${color}14` } : undefined}
    >
      <div className="app-stat-card__content">
        <div className="app-stat-card__copy">
          <p className="app-stat-card__label">{title}</p>
          <p className="app-stat-card__value" style={color ? { color } : undefined}>
            {value}
          </p>
          {sub && <p className="app-stat-card__sub">{sub}</p>}
        </div>
        {icon && (
          <div className="app-stat-card__icon" style={iconStyle} aria-hidden="true">
            {icon}
          </div>
        )}
      </div>
    </section>
  );
}
