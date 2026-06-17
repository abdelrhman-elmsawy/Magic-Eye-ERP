const isProd =
  process.env
    .NODE_ENV ===
  "production";

module.exports = {
  map: !isProd,

  plugins: {
    tailwindcss: {},

    autoprefixer: {},

    ...(isProd
      ? {
          cssnano: {
            preset: [
              "default",
              {
                discardComments: {
                  removeAll: true
                },

                normalizeWhitespace: true,

                mergeLonghand: true
              }
            ]
          }
        }
      : {})
  }
};