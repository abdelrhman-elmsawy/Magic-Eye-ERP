const isProd =
  process.env.NODE_ENV ===
  "production";

module.exports = {
  map: !isProd,

  plugins: {
    tailwindcss: {},

    autoprefixer: {},

    ...(isProd
      ? {
          cssnano: {
            options: {
              discardComments: {
                removeAll: true
              }
            }
          }
        }
      : {})
  }
};
