import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo
} from "react";

import {
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  X,
  BellRing
} from "lucide-react";

const ToastContext =
  createContext(null);

function uid() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random()}`;
}

export function ToastProvider({
  children
}) {
  const [toasts, setToasts] =
    useState([]);

  const timers =
    useRef({});

  /* ========================= */

  const removeToast =
    useCallback(
      (id) => {
        setToasts(
          (prev) =>
            prev.filter(
              (x) =>
                x.id !== id
            )
        );

        if (
          timers.current[id]
        ) {
          clearTimeout(
            timers.current[id]
          );

          delete timers
            .current[id];
        }
      },
      []
    );

  /* ========================= */

  const showToast =
    useCallback(
      (
        message,
        type =
          "success",
        duration = 3500,
        title
      ) => {
        const id = uid();

        const toast = {
          id,
          title,
          message:
            String(
              message ||
                "Done"
            ),
          type,
          duration
        };

        setToasts(
          (prev) =>
            [toast, ...prev]
              .slice(0, 5)
        );

        timers.current[id] =
          setTimeout(
            () =>
              removeToast(
                id
              ),
            duration
          );
      },
      [removeToast]
    );

  const success =
    useCallback(
      (
        m,
        d,
        t
      ) =>
        showToast(
          m,
          "success",
          d,
          t
        ),
      [showToast]
    );

  const error =
    useCallback(
      (
        m,
        d,
        t
      ) =>
        showToast(
          m,
          "error",
          d,
          t
        ),
      [showToast]
    );

  const warning =
    useCallback(
      (
        m,
        d,
        t
      ) =>
        showToast(
          m,
          "warning",
          d,
          t
        ),
      [showToast]
    );

  const info =
    useCallback(
      (
        m,
        d,
        t
      ) =>
        showToast(
          m,
          "info",
          d,
          t
        ),
      [showToast]
    );

  const clearAll =
    useCallback(() => {
      Object.values(
        timers.current
      ).forEach(
        clearTimeout
      );

      timers.current =
        {};

      setToasts([]);
    }, []);

  /* ========================= */

  useEffect(() => {
    function handler(e) {
      const d =
        e.detail;

      if (
        typeof d ===
        "string"
      ) {
        error(d);
        return;
      }

      showToast(
        d?.message ||
          "Notification",
        d?.type ||
          "info",
        d?.duration ||
          3500,
        d?.title
      );
    }

    window.addEventListener(
      "app-toast",
      handler
    );

    return () => {
      clearAll();

      window.removeEventListener(
        "app-toast",
        handler
      );
    };
  }, [
    error,
    showToast,
    clearAll
  ]);

  /* ========================= */

  const value =
    useMemo(
      () => ({
        showToast,
        success,
        error,
        warning,
        info,
        clearAll,
        removeToast
      }),
      [
        showToast,
        success,
        error,
        warning,
        info,
        clearAll,
        removeToast
      ]
    );

  /* ========================= */

  function getIcon(type) {
    if (
      type ===
      "success"
    )
      return (
        <CheckCircle2 size={18} />
      );

    if (
      type ===
      "error"
    )
      return (
        <XCircle size={18} />
      );

    if (
      type ===
      "warning"
    )
      return (
        <AlertTriangle size={18} />
      );

    return (
      <Info size={18} />
    );
  }

  function getTitle(type) {
    if (
      type ===
      "success"
    )
      return "Success";

    if (
      type ===
      "error"
    )
      return "Error";

    if (
      type ===
      "warning"
    )
      return "Warning";

    return "Info";
  }

  function getStyle(type) {
    if (
      type ===
      "success"
    )
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";

    if (
      type ===
      "error"
    )
      return "border-red-500/30 bg-red-500/10 text-red-200";

    if (
      type ===
      "warning"
    )
      return "border-amber-500/30 bg-amber-500/10 text-amber-200";

    return "border-sky-500/30 bg-sky-500/10 text-sky-200";
  }

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div className="app-toast-region fixed top-4 z-[9999] space-y-3" role="region" aria-label="Notifications">

        {toasts.map(
          (toast) => (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              aria-live={toast.type === "error" ? "assertive" : "polite"}
              aria-atomic="true"
              className={`rounded-3xl border shadow-2xl backdrop-blur-md px-4 py-4 animate-[toastIn_.25s_ease] ${getStyle(
                toast.type
              )}`}
            >
              <div className="flex gap-3">

                <div className="mt-0.5" aria-hidden="true">
                  {getIcon(
                    toast.type
                  )}
                </div>

                <div className="flex-1">

                  <div className="font-semibold text-sm flex items-center gap-2">
                    <BellRing size={14} aria-hidden="true" />

                    {toast.title ||
                      getTitle(
                        toast.type
                      )}
                  </div>

                  <p className="text-sm mt-1 break-words">
                    {
                      toast.message
                    }
                  </p>

                  <div className="h-1 rounded-full bg-white/10 overflow-hidden mt-3">

                    <div
                      className="h-full bg-white/40 animate-[toastBar_linear_forwards]"
                      style={{
                        animationDuration:
                          `${toast.duration}ms`
                      }}
                    />

                  </div>

                </div>

                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() =>
                    removeToast(
                      toast.id
                    )
                  }
                  className="w-8 h-8 rounded-xl hover:bg-white/10 flex items-center justify-center"
                >
                  <X size={15} aria-hidden="true" />
                </button>

              </div>
            </div>
          )
        )}

      </div>

      <style>
        {`
        @keyframes toastIn{
          from{
            opacity:0;
            transform:translateY(-12px) scale(.96);
          }
          to{
            opacity:1;
            transform:translateY(0) scale(1);
          }
        }

        @keyframes toastBar{
          from{width:100%}
          to{width:0%}
        }
        `}
      </style>

    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx =
    useContext(
      ToastContext
    );

  if (!ctx) {
    throw new Error(
      "useToast must be used inside ToastProvider"
    );
  }

  return ctx;
}
