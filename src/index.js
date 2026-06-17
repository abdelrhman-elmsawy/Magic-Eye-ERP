import React from "react";

import ReactDOM from "react-dom/client";

import "./styles.css";

import App from "./App";

import ErrorBoundary from "./components/ErrorBoundary";

import { ToastProvider } from "./context/ToastContext";

/* =====================================
   ROOT
===================================== */

const container =
  document.getElementById(
    "root"
  );

if (!container) {
  throw new Error(
    "Root element not found."
  );
}

const root =
  ReactDOM.createRoot(
    container
  );

/* =====================================
   HELPERS
===================================== */

function getSystemTheme() {
  return window.matchMedia(
    "(prefers-color-scheme: dark)"
  ).matches
    ? "dark"
    : "light";
}

/* =====================================
   BOOT SETTINGS
===================================== */

function bootSettings() {
  try {

    const theme =
      localStorage.getItem(
        "theme"
      ) ||
      getSystemTheme();

    const language =
      localStorage.getItem(
        "language"
      ) || "ar";

    const html =
      document.documentElement;

    /* theme */

    html.classList.remove(
      "dark",
      "light"
    );

    html.classList.add(
      theme
    );

    html.setAttribute(
      "data-theme",
      theme
    );

    /* language */

    html.lang =
      language;

    html.dir =
      language === "ar"
        ? "rtl"
        : "ltr";

  } catch (
    error
  ) {

    console.error(
      "Boot settings failed:",
      error
    );
  }
}

/* =====================================
   APP EVENTS
===================================== */

function registerGlobalEvents() {

  window.addEventListener(
    "unhandledrejection",
    (event) => {
      console.error(
        "Unhandled Promise:",
        event.reason
      );
    }
  );

  window.addEventListener(
    "error",
    (event) => {
      console.error(
        "Global Error:",
        event.error
      );
    }
  );
}

/* =====================================
   LOADING SCREEN
===================================== */

function AppLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
      <div className="animate-pulse text-lg font-medium">
        Loading Magic Eye ERP...
      </div>
    </div>
  );
}

/* =====================================
   BOOT
===================================== */

bootSettings();

registerGlobalEvents();

/* =====================================
   RENDER
===================================== */

root.render(
  <React.StrictMode>

    <React.Suspense
      fallback={
        <AppLoader />
      }
    >

      <ErrorBoundary>

        <ToastProvider>

          <App />

        </ToastProvider>

      </ErrorBoundary>

    </React.Suspense>

  </React.StrictMode>
);