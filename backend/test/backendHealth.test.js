const test = require("node:test");
const assert = require("node:assert/strict");
const { waitForBackendHealth } = require("../../desktop/backendHealth");

test("waits through transient backend failures until the supervisor restores health", async () => {
  const outcomes = [new Error("connection refused"), false, true];
  const delays = [];
  let checks = 0;

  await waitForBackendHealth({
    port: 5123,
    retries: 4,
    retryDelayMs: 250,
    checkHealth: async () => {
      checks += 1;
      const outcome = outcomes.shift();
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
    delay: async (milliseconds) => delays.push(milliseconds)
  });

  assert.equal(checks, 3);
  assert.deepEqual(delays, [250, 250]);
});

test("fails with a bounded error after exhausting backend health retries", async () => {
  let checks = 0;
  let delays = 0;

  await assert.rejects(
    waitForBackendHealth({
      port: 5124,
      retries: 3,
      checkHealth: async () => {
        checks += 1;
        return false;
      },
      delay: async () => {
        delays += 1;
      }
    }),
    /Backend failed to become healthy on port 5124/
  );

  assert.equal(checks, 3);
  assert.equal(delays, 2);
});

test("rejects invalid health-check configuration", () => {
  assert.throws(() => waitForBackendHealth({ checkHealth: null }), /health check function/);
  assert.throws(() => waitForBackendHealth({ checkHealth: () => true, retries: 0 }), /positive integer/);
});
