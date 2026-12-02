"use strict";

const tar = require("tar-native");
const { Writable } = require("node:stream");

/**
 * Keep the Node.js writable-stream extraction form used by node-gyp 12.x.
 * The upstream tar 8 API requires a Web ReadableStream in options.input.
 * File-based extraction and all other tar commands are delegated directly.
 */
function extract(options = {}) {
  if (options.file != null || options.input != null) {
    return tar.extract(options);
  }

  const input = new TransformStream();
  const writer = input.writable.getWriter();
  const extraction = tar.extract({
    ...options,
    input: input.readable
  });

  let inputClosed = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      writer.write(new Uint8Array(chunk)).then(
        () => callback(),
        (error) => callback(error)
      );
    },
    final(callback) {
      inputClosed = true;
      writer.close()
        .then(() => extraction)
        .then(() => callback(), callback);
    },
    destroy(error, callback) {
      if (!inputClosed) {
        writer.abort(error).catch(() => {});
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
