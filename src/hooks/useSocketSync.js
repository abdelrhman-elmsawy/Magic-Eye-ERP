import { useEffect, useRef } from "react";
import socketService from "../socket";

/* =====================================
   CONFIG
===================================== */

const RELOAD_DELAY = 350;

/* =====================================
   EVENTS
===================================== */

const EVENTS = [
  "productsUpdated",
  "salesUpdated",
  "purchasesUpdated",
  "customersUpdated",
  "suppliersUpdated",
  "usersUpdated",
  "installmentsUpdated",
  "dashboardUpdated",
  "systemUpdated"
];

/* =====================================
   SHARED SOCKET SERVICE
===================================== */

export function getSocket(branchId) {
  return socketService.connectSocket(null, branchId);
}

export function reconnectSocket(token, branchId) {
  socketService.disconnectSocket();
  return socketService.connectSocket(token, branchId);
}

export function destroySocket() {
  socketService.disconnectSocket();
}

/* =====================================
   HOOK
===================================== */

export default function useSocketSync(
  loadAll,
  setConnected,
  branchId
) {

  const timerRef =
    useRef(null);

  const hiddenRef =
    useRef(document.hidden);

  useEffect(() => {
    if (!Number.isSafeInteger(Number(branchId)) || Number(branchId) <= 0) {
      setConnected(false);
      return undefined;
    }

    const socket =
      getSocket(branchId);

    /* =========================
       SMART RELOAD
    ========================= */

    const smartReload =
      () => {

        if (
          hiddenRef.current
        ) {
          return;
        }

        clearTimeout(
          timerRef.current
        );

        timerRef.current =
          setTimeout(
            async () => {

              try {

                await loadAll(
                  true
                );

              } catch (
                error
              ) {

                console.error(
                  "Reload failed:",
                  error
                );

              }

            },
            RELOAD_DELAY
          );

      };

    /* =========================
       CONNECTION EVENTS
    ========================= */

    const onConnect =
      () => {

        setConnected(
          true
        );

        smartReload();

      };

    const onDisconnect =
      () => {

        setConnected(
          false
        );

      };

    const onError =
      (err) => {

        console.error(
          "Socket error:",
          err?.message ||
          err
        );

        setConnected(
          false
        );

      };

    const onReconnect =
      () => {

        setConnected(
          true
        );

        smartReload();

      };

    /* =========================
       WINDOW EVENTS
    ========================= */

    const online =
      () => {

        setConnected(
          true
        );

        smartReload();

      };

    const offline =
      () => {

        setConnected(
          false
        );

      };

    /* =========================
       VISIBILITY
    ========================= */

    const visibility =
      () => {

        hiddenRef.current =
          document.hidden;

        if (
          !document.hidden
        ) {
          smartReload();
        }

      };

    /* =========================
       SOCKET EVENTS
    ========================= */

    const manager = socket.io;

    socket.on(
      "connect",
      onConnect
    );

    socket.on(
      "disconnect",
      onDisconnect
    );

    socket.on(
      "connect_error",
      onError
    );

    manager.on(
      "reconnect",
      onReconnect
    );

    manager.on(
      "reconnect_attempt",
      onDisconnect
    );

    EVENTS.forEach(
      (event) => {

        socket.on(
          event,
          smartReload
        );

      }
    );

    /* =========================
       BROWSER EVENTS
    ========================= */

    window.addEventListener(
      "online",
      online
    );

    window.addEventListener(
      "offline",
      offline
    );

    document.addEventListener(
      "visibilitychange",
      visibility
    );

    /* =========================
       CLEANUP
    ========================= */

    return () => {

      clearTimeout(
        timerRef.current
      );

      socket.off(
        "connect",
        onConnect
      );

      socket.off(
        "disconnect",
        onDisconnect
      );

      socket.off(
        "connect_error",
        onError
      );

      manager.off(
        "reconnect",
        onReconnect
      );

      manager.off(
        "reconnect_attempt",
        onDisconnect
      );

      EVENTS.forEach(
        (event) => {

          socket.off(
            event,
            smartReload
          );

        }
      );

      window.removeEventListener(
        "online",
        online
      );

      window.removeEventListener(
        "offline",
        offline
      );

      document.removeEventListener(
        "visibilitychange",
        visibility
      );

      destroySocket();

    };

  }, [
    loadAll,
    setConnected,
    branchId
  ]);

}
