import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

/* =====================================
   CONFIG
===================================== */

const RELOAD_DELAY = 350;

const LOCAL_HOSTS = [
  "localhost",
  "127.0.0.1"
];

/* =====================================
   SOCKET URL
===================================== */

function getSocketURL() {
  const env =
    process.env.REACT_APP_SOCKET_URL;

  if (env) {
    return env;
  }

  if (
    ["file:", "magic-eye:"].includes(
      window.location.protocol
    )
  ) {
    return "http://127.0.0.1:5000";
  }

  if (
    LOCAL_HOSTS.includes(
      window.location.hostname
    )
  ) {
    return "http://127.0.0.1:5000";
  }

  return window.location.origin;
}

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
   SOCKET SINGLETON
===================================== */

let socketInstance = null;

/* =====================================
   GET SOCKET
===================================== */

export function getSocket() {
  if (!socketInstance) {
    socketInstance = io(
      getSocketURL(),
      {
        transports: [
          "websocket"
        ],

        withCredentials:
          true
      }
    );
  }

  return socketInstance;
}

/* =====================================
   RECONNECT SOCKET
===================================== */

export function reconnectSocket(
  token
) {

  if (socketInstance) {
    socketInstance.removeAllListeners();

    socketInstance.disconnect();

    socketInstance = null;
  }

  socketInstance = io(
    getSocketURL(),
    {
      transports: [
        "websocket"
      ],

      withCredentials:
        true,

      auth: token
        ? { token }
        : {}
    }
  );

  return socketInstance;
}

/* =====================================
   DESTROY SOCKET
===================================== */

export function destroySocket() {

  if (socketInstance) {

    socketInstance.removeAllListeners();

    socketInstance.disconnect();

    socketInstance = null;
  }
}

/* =====================================
   HOOK
===================================== */

export default function useSocketSync(
  loadAll,
  setConnected
) {

  const timerRef =
    useRef(null);

  const hiddenRef =
    useRef(document.hidden);

  useEffect(() => {

    const socket =
      getSocket();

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

    };

  }, [
    loadAll,
    setConnected
  ]);

}
