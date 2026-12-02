"use strict";

const tar = require("tar8");
const { PassThrough, Readable, Writable } = require("node:stream");

/**
 * Keep the Node.js writable-stream extraction form expected by node-gyp 12.x.
 * Patched node-tar 8 uses Web Streams and requires its input explicitly.
 * The adapter bridges Node Writable input to a Web ReadableStream and waits
 * for extraction completion before allowing the caller's pipeline to finish.
 */
function extract(options = {}) {
  if (options.file != null || options.input != null) {
    return tar.extract(options);
  }

  const source = new PassThrough();
  const extraction = tar.extract({
    ...options,
    input: Readable.toWeb(source)
  });

  const output = new Writable({
    write(chunk, encoding, callback) {
      if (source.write(chunk)) {
        callback();
      } else {
        source.once("drain", callback);
      }
    },
    final(callback) {
      source.end();
      extraction.then(() => callback(), callback);
    },
    destroy(error, callback) {
      if (!source.destroyed) {
        source.destroy(error || undefined);
      }
      callback(error);
    }
  });

  extraction.catch((error) => {
    if (!output.destroyed) {
      output.destroy(error);
    }
  });

  return output;
}

module.exports = {
  ...tar,
  extract
};
