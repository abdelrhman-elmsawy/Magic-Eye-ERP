function defaultDelay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function waitForBackendHealth({
  checkHealth,
  retries = 40,
  retryDelayMs = 500,
  port = 5000,
  delay = defaultDelay
}) {
  if (typeof checkHealth !== "function") {
    throw new TypeError("A backend health check function is required.");
  }
  if (!Number.isInteger(retries) || retries < 1) {
    throw new RangeError("Backend health retries must be a positive integer.");
  }
  if (typeof delay !== "function") {
    throw new TypeError("A delay function is required.");
  }

  return (async () => {
    for (let attempt = 0; attempt < retries; attempt += 1) {
      try {
        if (await checkHealth()) return;
      } catch {
        // A refused connection is expected while the supervisor is relaunching
        // the backend. Continue through the bounded startup/recovery window.
      }

      if (attempt < retries - 1) {
        await delay(retryDelayMs);
      }
    }

    throw new Error(`Backend failed to become healthy on port ${port}. Check the app logs for details.`);
  })();
}

module.exports = { waitForBackendHealth };
