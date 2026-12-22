import { io } from "socket.io-client";

/* =====================================
   SOCKET INSTANCE
===================================== */

let socket = null;

/* =====================================
   HELPERS
===================================== */

function isDev() {
  return Boolean(import.meta.env?.DEV);
}

function log(
  ...args
) {
  if (
    isDev()
  ) {
    console.log(
      ...args
    );
  }
}

function toast(
  message,
  type = "info"
) {
  try {
    window.dispatchEvent(
      new CustomEvent(
        "app-toast",
        {
          detail: {
            message,
            type
          }
        }
      )
    );
  } catch {}
}

/* =====================================
   BASE URL
===================================== */

function getSocketURL() {

  const runtimeBase = window.magicEye?.apiBaseUrl;
  if (runtimeBase) return runtimeBase.replace(/\/api\/?$/, "");

  const socketEnv = import.meta.env?.VITE_SOCKET_URL;
  if (socketEnv) return socketEnv;

  const env = import.meta.env?.VITE_API_URL;

  if (env) {
    return env.replace(
      /\/api\/?$/,
      ""
    );
  }

  const protocol =
    window.location
      .protocol;

  const host =
    window.location
      .hostname;

  /* Electron */

  if (
    protocol === "file:" ||
    protocol === "magic-eye:"
  ) {
    return "http://127.0.0.1:5000";
  }

  /* Localhost */

  if (
    [
      "localhost",
      "127.0.0.1"
    ].includes(host)
  ) {
    return "http://127.0.0.1:5000";
  }

  /* Production */

  return window.location
    .origin;
}

/* =====================================
   CONNECT
===================================== */

export function connectSocket(token, branchId) {
  const authToken =
    token || localStorage.getItem("token");
  const parsedBranchId = Number(branchId);
  const validBranchId = Number.isSafeInteger(parsedBranchId) && parsedBranchId > 0
    ? parsedBranchId
    : null;

  if (socket && Number(socket.auth?.branchId || 0) !== Number(validBranchId || 0)) {
    disconnectSocket();
  }

  const authPayload = {
    ...(authToken ? { token: authToken } : {}),
    ...(validBranchId ? { branchId: validBranchId } : {})
  };

  if (socket) {
    socket.auth = authPayload;

    if (!socket.connected && !socket.active) {
      socket.connect();
    }

    return socket;
  }

  socket = io(
    getSocketURL(),
    {
      auth: authPayload,
      autoConnect:
        true,

      transports: [
        "websocket",
        "polling"
      ],

      reconnection:
        true,

      reconnectionAttempts:
        15,

      reconnectionDelay:
        1000,

      timeout:
        10000,

      withCredentials:
        true
    }
  );

  /* =====================================
     EVENTS
  ===================================== */

  let hasConnectedOnce = false;
  let lostConnection = false;

  socket.on(
    "connect",
    () => {

      log(
        "Socket Connected:",
        socket.id
      );

      if (hasConnectedOnce && lostConnection) {
        toast(
          "Connected to server",
          "success"
        );
      }

      hasConnectedOnce = true;
      lostConnection = false;
    }
  );

  socket.on(
    "disconnect",
    (
      reason
    ) => {

      log(
        "Socket Disconnected:",
        reason
      );

      if (
        reason !==
        "io client disconnect"
      ) {
        lostConnection = true;
        toast(
          "Connection lost",
          "warning"
        );
      }
    }
  );

  socket.on(
    "connect_error",
    (
      err
    ) => {

      log(
        "Socket Error:",
        err.message
      );

      toast(
        "Socket connection failed",
        "error"
      );
    }
  );

  socket.io.on(
    "reconnect",
    () => {

      log(
        "Socket Reconnected"
      );

      toast(
        "Reconnected successfully",
        "success"
      );
    }
  );

  socket.io.on(
    "reconnect_attempt",
    (
      attempt
    ) => {

      log(
        "Reconnect Attempt:",
        attempt
      );
    }
  );

  socket.io.on(
    "reconnect_error",
    (
      err
    ) => {

      log(
        "Reconnect Error:",
        err
      );
    }
  );

  return socket;
}

/* =====================================
   GET SOCKET
===================================== */

export function getSocket() {
  return socket;
}

/* =====================================
   DISCONNECT
===================================== */

export function disconnectSocket() {

  if (
    socket
  ) {

    socket.removeAllListeners();
    socket.io.removeAllListeners();

    socket.disconnect();

    socket = null;

    log(
      "Socket Destroyed"
    );
  }
}

/* =====================================
   EXPORT
===================================== */

export default {
  connectSocket,
  getSocket,
  disconnectSocket
};
