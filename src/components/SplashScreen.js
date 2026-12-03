import {
  useEffect,
  useRef,
  useState
} from "react";

import {
  Sparkles
} from "lucide-react";

import { safeText } from "../utils/strings"; // Import safeText
import { APP_VERSION } from "../utils/appVersion";

export default function SplashScreen({
  onFinish
}) {
  const [hide, setHide] =
    useState(false);

  const [progress, setProgress] =
    useState(0);

  const done =
    useRef(false);

  useEffect(() => {
    const bar =
      setInterval(() => {
        setProgress(
          (p) =>
            p >= 96
              ? p
              : p + 4
        );
      }, 80);

    const t1 =
      setTimeout(() => {
        setHide(true);
      }, 2200);

    const t2 =
      setTimeout(() => {
        if (
          done.current
        )
          return;

        done.current =
          true;

        setProgress(
          100
        );

        onFinish?.();
      }, 2800);

    return () => {
      clearInterval(
        bar
      );

      clearTimeout(
        t1
      );

      clearTimeout(
        t2
      );
    };
  }, [onFinish]);

  return (
    <div
      className={`fixed inset-0 z-[9999] bg-slate-950 flex items-center justify-center transition-all duration-700 ${
        hide
          ? "opacity-0 scale-105 pointer-events-none"
          : "opacity-100"
      }`}
    >
      <div className="w-[92%] max-w-md rounded-[32px] border border-white/10 bg-white/5 backdrop-blur-xl p-8 text-center shadow-2xl">

        {/* LOGO */}

        <div className="w-[78px] h-[78px] rounded-[24px] mx-auto mb-5 grid place-items-center bg-gradient-to-br from-indigo-600 to-violet-600 shadow-lg shadow-indigo-500/30 animate-pulse">

          <Sparkles
            size={34}
            className="text-white"
          />

        </div>

        {/* TITLE */}

        <h1 className="text-4xl font-extrabold tracking-tight">
          Magic Eye
        </h1>

        <p className="mt-2 text-slate-400 tracking-wide">
          Smart ERP System
        </p>

        {/* LOADER */}

        <div className="mt-7">

          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
              style={{
                width:
                  `${progress}%`
              }}
            />
          </div>

          <div className="mt-3 text-xs text-slate-400 flex items-center justify-between">
            <span>
              Loading your workspace...
            </span>

            <span>
              {progress}%
            </span>
          </div>

        </div>

        {/* FOOTER */}

        <div className="mt-6 text-[11px] text-slate-500">
          Version {APP_VERSION} Premium
        </div>

      </div>
    </div>
  );
}
