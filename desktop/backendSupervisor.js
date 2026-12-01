const DEFAULT_RESTART_DELAYS = [1000, 2000, 5000];

function createBackendSupervisor({
  spawn,
  onSpawn = () => {},
  onError = () => {},
  onExit = () => {},
  onFatal = () => {},
  log = () => {},
  restartDelays = DEFAULT_RESTART_DELAYS,
  shutdownGraceMs = 5000,
  shutdownKillWaitMs = 1500,
  setTimer = setTimeout,
  clearTimer = clearTimeout
}) {
  if (typeof spawn !== "function") {
    throw new TypeError("A backend spawn function is required.");
  }

  let child = null;
  let stopping = false;
  let restartCount = 0;
  let restartTimer = null;
  let stopPromise = null;

  function scheduleRestart(error) {
    if (stopping) return false;

    if (restartCount >= restartDelays.length) {
      onFatal(error instanceof Error ? error : new Error(String(error)));
      return false;
    }

    const delay = restartDelays[restartCount];
    restartCount += 1;
    log(`Backend restart scheduled in ${delay}ms (attempt ${restartCount}/${restartDelays.length}).`);

    restartTimer = setTimer(() => {
      restartTimer = null;
      launch();
    }, delay);

    return true;
  }

  function launch() {
    if (stopping) return null;
    if (child && child.exitCode === null && child.signalCode === null) {
      return child;
    }

    try {
      const processHandle = spawn();
      if (!processHandle || typeof processHandle.once !== "function" || typeof processHandle.kill !== "function") {
        throw new TypeError("Backend spawn did not return a child-process handle.");
      }

      child = processHandle;
      onSpawn(processHandle);

      processHandle.on("error", (error) => {
        onError(error);
      });

      processHandle.once("close", (code, signal) => {
        if (child === processHandle) child = null;

        const reason = new Error(
          `Backend process exited unexpectedly (code: ${code ?? "none"}, signal: ${signal || "none"}).`
        );
        const restartScheduled = scheduleRestart(reason);
        onExit({ code, signal, restartScheduled });
      });

      return processHandle;
    } catch (error) {
      onError(error);
      scheduleRestart(error);
      return null;
    }
  }

  function stop() {
    if (stopPromise) return stopPromise;

    stopping = true;
    if (restartTimer !== null) {
      clearTimer(restartTimer);
      restartTimer = null;
    }

    const processHandle = child;
    if (!processHandle) {
      stopPromise = Promise.resolve();
      return stopPromise;
    }

    stopPromise = new Promise((resolve) => {
      let finished = false;
      let graceTimer = null;
      let killWaitTimer = null;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (graceTimer !== null) clearTimer(graceTimer);
        if (killWaitTimer !== null) clearTimer(killWaitTimer);
        processHandle.removeListener("close", finish);
        if (child === processHandle) child = null;
        resolve();
      };

      if (processHandle.exitCode !== null || processHandle.signalCode !== null) {
        finish();
        return;
      }

      processHandle.once("close", finish);

      try {
        processHandle.kill("SIGTERM");
      } catch (error) {
        onError(error);
      }

      graceTimer = setTimer(() => {
        if (finished) return;
        log("Backend did not stop after SIGTERM; sending SIGKILL.");
        try {
          processHandle.kill("SIGKILL");
        } catch (error) {
          onError(error);
        }
        killWaitTimer = setTimer(finish, shutdownKillWaitMs);
      }, shutdownGraceMs);
    });

    return stopPromise;
  }

  return {
    start: launch,
    stop,
    markHealthy() {
      restartCount = 0;
    },
    getProcess() {
      return child;
    },
    isStopping() {
      return stopping;
    }
  };
}

module.exports = { createBackendSupervisor };
