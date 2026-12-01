import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react({ include: /\\.[jt]sx?$/ })],
  esbuild: {
    loader: "jsx",
    include: /src[\\/].*\\.js$/,
    exclude: []
  },
  optimizeDeps: {
    noDiscovery: true,
    entries: ["tests/frontend/index.html"],
    esbuildOptions: {
      loader: { ".js": "jsx" }
    }
  },
  server: {
    host: "127.0.0.1",
    port: 4174,
    strictPort: true
  }
});
