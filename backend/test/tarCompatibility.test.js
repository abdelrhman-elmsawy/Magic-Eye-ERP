"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const tar = require("tar");
const { createReadStream } = require("node:fs");

test("tar 8 compatibility adapter supports file and Node writable-stream extraction", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "magic-eye-tar-compat-"));
  const source = path.join(root, "source");
  const fileBasedTarget = path.join(root, "file-based-target");
  const streamTarget = path.join(root, "stream-target");
  const archive = path.join(root, "fixture.tar");

  try {
    fs.mkdirSync(source, { recursive: true });
    fs.mkdirSync(fileBasedTarget, { recursive: true });
    fs.mkdirSync(streamTarget, { recursive: true });
    fs.writeFileSync(path.join(source, "fixture.txt"), "tar-v8-compatibility");

    await tar.create({ file: archive, cwd: source, portable: true }, ["fixture.txt"]);

    await tar.extract({ file: archive, cwd: fileBasedTarget });
    assert.equal(
      fs.readFileSync(path.join(fileBasedTarget, "fixture.txt"), "utf8"),
      "tar-v8-compatibility"
    );

    await pipeline(
      createReadStream(archive),
      tar.extract({ cwd: streamTarget })
    );
    assert.equal(
      fs.readFileSync(path.join(streamTarget, "fixture.txt"), "utf8"),
      "tar-v8-compatibility"
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
