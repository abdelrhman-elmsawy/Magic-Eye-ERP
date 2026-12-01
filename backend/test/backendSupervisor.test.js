const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createBackendSupervisor } = require("../../desktop/backendSupervisor");

class FakeChild extends EventEmitter {
  constructor() {
    super();
    this.exitCode = null;
    this.signalCode = null;
    this.killed = false;
    this.signals = [];
  }

  kill(signal) {
    this.killed = true;
    this.signals.push(signal);
    return true;
  }

  close(code = 1, signal = null) {
    this.exitCode = code;
    this.signalCode = signal;
    this.emit("close", code, signal);
  }
}

function createFakeTimers() {
  let nextId = 1;
  const timers = new Map();

  return {
    setTimer(callback, delay) {
      const id = nextId++;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    runNext() {
      const entry = timers.entries().next().value;
      assert.ok(entry, "expected a pending timer");
      const [id, timer] = entry;
      timers.delete(id);
      timer.callback();
      return timer.delay;
    },
    get size() {
      return timers.size;
    }
  };
}

test("restarts an unexpectedly closed backend without overlapping processes", () => {
  const timers = createFakeTimers();
  const children = [];
  const supervisor = createBackendSupervisor({
    spawn: () => {
      const child = new FakeChild();
      children.push(child);
      return child;
    },
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    restartDelays: [10, 20]
  });

  const first = supervisor.start();
  assert.equal(supervisor.start(), first);
  assert.equal(children.length, 1);

  first.close(1);
  assert.equal(supervisor.getProcess(), null);
  assert.equal(timers.size, 1);

  timers.runNext();
  assert.equal(children.length, 2);
  assert.equal(supervisor.getProcess(), children[1]);
});

test("resets the restart budget after the backend becomes healthy", () => {
  const timers = createFakeTimers();
  const children = [];
  const fatalErrors = [];
  const supervisor = createBackendSupervisor({
    spawn: () => {
      const child = new FakeChild();
      children.push(child);
      return child;
    },
    onFatal: (error) => fatalErrors.push(error),
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    restartDelays: [10]
  });

  supervisor.start().close(1);
  timers.runNext();
  supervisor.markHealthy();

  children[1].close(1);
  timers.runNext();
  assert.equal(children.length, 3);
  assert.equal(fatalErrors.length, 0);
});

test("stops gracefully with SIGTERM and does not schedule a restart", async () => {
  const timers = createFakeTimers();
  const child = new FakeChild();
  const supervisor = createBackendSupervisor({
    spawn: () => child,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer
  });

  supervisor.start();
  const stopped = supervisor.stop();

  assert.deepEqual(child.signals, ["SIGTERM"]);
  assert.equal(supervisor.isStopping(), true);
  child.close(0, "SIGTERM");
  await stopped;

  assert.equal(timers.size, 0);
  assert.equal(supervisor.getProcess(), null);
});

test("forces termination after the graceful shutdown deadline", async () => {
  const timers = createFakeTimers();
  const child = new FakeChild();
  const supervisor = createBackendSupervisor({
    spawn: () => child,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    shutdownGraceMs: 25,
    shutdownKillWaitMs: 5
  });

  supervisor.start();
  const stopped = supervisor.stop();

  timers.runNext();
  assert.deepEqual(child.signals, ["SIGTERM", "SIGKILL"]);
  timers.runNext();
  await stopped;
  assert.equal(supervisor.getProcess(), null);
});

test("stops retrying and reports a fatal error after the bounded restart budget", () => {
  const timers = createFakeTimers();
  const children = [];
  const fatalErrors = [];
  const supervisor = createBackendSupervisor({
    spawn: () => {
      const child = new FakeChild();
      children.push(child);
      return child;
    },
    onFatal: (error) => fatalErrors.push(error),
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    restartDelays: [10]
  });

  supervisor.start().close(1);
  timers.runNext();
  children[1].close(1);

  assert.equal(fatalErrors.length, 1);
  assert.match(fatalErrors[0].message, /exited unexpectedly/);
  assert.equal(timers.size, 0);
});
