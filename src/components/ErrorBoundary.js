import React from "react";

/* =====================================
   CONFIG
===================================== */

const isDev =
  process.env.NODE_ENV !==
  "production";

/* =====================================
   COMPONENT
===================================== */

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);

    this.state = {
      hasError: false,
      error: null
    };
  }

  /* =====================================
     STATIC ERROR
  ===================================== */

  static getDerivedStateFromError(
    error
  ) {
    return {
      hasError: true,
      error
    };
  }

  /* =====================================
     CATCH
  ===================================== */

  componentDidCatch(
    error,
    info
  ) {
    console.error(
      "App Crash:",
      error,
      info
    );

    /* future:
    sendToServer(error, info)
    */
  }

  /* =====================================
     ACTIONS
  ===================================== */

  reloadPage = () => {
    window.location.reload();
  };

  tryAgain = () => {
    this.setState({
      hasError: false,
      error: null
    });
  };

  goHome = () => {
    window.location.href = "/";
  };

  /* =====================================
     RENDER
  ===================================== */

  render() {
    if (
      this.state.hasError
    ) {
      return (
        <div className="min-h-[450px] flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-3xl border border-red-500/20 bg-red-500/10 p-8 text-center">

            <div className="w-16 h-16 mx-auto rounded-3xl bg-red-500/20 flex items-center justify-center text-3xl mb-5">
              ⚠️
            </div>

            <h2 className="text-2xl font-bold text-red-400 mb-3">
              حدث خطأ غير متوقع
            </h2>

            <p className="text-white/70 mb-6">
              حصلت مشكلة داخل الصفحة الحالية.
            </p>

            {isDev &&
              this.state.error && (
                <div className="mb-6 text-left rounded-2xl bg-black/30 p-4 text-xs text-red-200 overflow-auto max-h-44">
                  {String(
                    this.state.error
                      ?.stack ||
                      this.state.error
                  )}
                </div>
              )}

            <div className="grid sm:grid-cols-3 gap-3">

              <button
                onClick={
                  this.tryAgain
                }
                className="h-12 rounded-2xl bg-white/10 hover:bg-white/15 transition"
              >
                إعادة المحاولة
              </button>

              <button
                onClick={
                  this.goHome
                }
                className="h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-500 transition"
              >
                الصفحة الرئيسية
              </button>

              <button
                onClick={
                  this.reloadPage
                }
                className="h-12 rounded-2xl bg-red-500 hover:bg-red-600 transition"
              >
                إعادة التحميل
              </button>

            </div>

          </div>
        </div>
      );
    }

    return (
      <>
        {
          this.props
            .children
        }
      </>
    );
  }
}