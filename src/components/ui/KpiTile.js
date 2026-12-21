import { motion, useReducedMotion } from "framer-motion";

const VALID_TONES = new Set(["sky", "mint", "lemon", "coral", "ocean", "glass"]);

export default function KpiTile({
  title,
  value,
  sub,
  icon,
  tone = "glass",
  sparkline = null,
  index = 0,
  className = ""
}) {
  const shouldReduceMotion = useReducedMotion();
  const safeTone = VALID_TONES.has(tone) ? tone : "glass";
  const hasSparkline = Array.isArray(sparkline) && sparkline.length >= 2;
  const maxSpark = hasSparkline
    ? Math.max(1, ...sparkline.map((point) => Math.max(0, Number(point) || 0)))
    : 1;

  const tileClasses =
    safeTone === "glass"
      ? `app-stat-card cb-tile-glass ${className}`.trim()
      : `cb-tile cb-${safeTone} ${className}`.trim();

  return (
    <motion.section
      className={tileClasses}
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        shouldReduceMotion
          ? { duration: 0 }
          : { duration: 0.28, delay: Math.min(index * 0.04, 0.24), ease: [0.22, 1, 0.36, 1] }
      }
    >
      <div className="cb-tile__head">
        <div className="cb-tile__copy">
          <p className="cb-tile__label">{title}</p>
          <p className="cb-tile__value app-number">{value}</p>
        </div>
        {icon && (
          <div className="cb-tile__icon" aria-hidden="true">
            {icon}
          </div>
        )}
      </div>

      {hasSparkline && (
        <div className="cb-tile__spark" aria-hidden="true">
          {sparkline.map((point, idx) => {
            const safeVal = Math.max(0, Number(point) || 0);
            const pct = safeVal === 0 ? 8 : Math.max(14, Math.round((safeVal / maxSpark) * 100));
            const isLatest = idx === sparkline.length - 1;
            return (
              <span
                key={idx}
                className={isLatest ? "cb-tile__spark-bar is-latest" : "cb-tile__spark-bar"}
                style={{ height: `${pct}%` }}
              />
            );
          })}
        </div>
      )}

      {sub && <p className="cb-tile__sub">{sub}</p>}
    </motion.section>
  );
}
