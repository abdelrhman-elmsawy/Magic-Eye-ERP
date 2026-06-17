import {
  useEffect,
  useMemo,
  useState
} from "react";

import {
  Clock3
} from "lucide-react";

/* =====================================
   COMPONENT
===================================== */

export default function LiveClock({
  locale = "en-GB",
  hour12 = false,
  showSeconds = true
}) {
  const [time, setTime] =
    useState(
      new Date()
    );

  /* =====================================
     LIVE UPDATE
  ===================================== */

  useEffect(() => {
    const timer =
      setInterval(
        () =>
          setTime(
            new Date()
          ),
        1000
      );

    return () =>
      clearInterval(
        timer
      );
  }, []);

  /* =====================================
     FORMAT
  ===================================== */

  const dateText =
    useMemo(() => {
      return time.toLocaleDateString(
        locale,
        {
          weekday:
            "short",
          day:
            "2-digit",
          month:
            "short",
          year:
            "numeric"
        }
      );
    }, [
      time,
      locale
    ]);

  const clockText =
    useMemo(() => {
      return time.toLocaleTimeString(
        locale,
        {
          hour:
            "2-digit",
          minute:
            "2-digit",
          second:
            showSeconds
              ? "2-digit"
              : undefined,
          hour12
        }
      );
    }, [
      time,
      locale,
      hour12,
      showSeconds
    ]);

  const pulse =
    time
      .getSeconds() %
      2 ===
    0;

  /* =====================================
     UI
  ===================================== */

  return (
    <div className="badge flex items-center justify-center gap-2 min-w-[250px] px-4 py-2 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md">

      <Clock3
        size={16}
        className={`text-indigo-400 transition ${
          pulse
            ? "opacity-100"
            : "opacity-60"
        }`}
      />

      <span className="text-sm font-medium whitespace-nowrap">

        {dateText}

        <span className="mx-2 text-slate-500">
          •
        </span>

        {clockText}

      </span>

    </div>
  );
}