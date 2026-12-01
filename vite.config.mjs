import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react({ include: /\.[jt]sx?$/ })],
  esbuild: {
    loader: "jsx",
    include: /src[\\/].*\.js$/,
    exclude: []
  },
  optimizeDeps: {
    entries: ["tests/frontend/index.html"],
    esbuildOptions: {
      loader: { ".js": "jsx" }
    }
  },
  base: "./",
  build: {
    outDir: "build",
    emptyOutDir: true
  },
  server: {
    host: "127.0.0.1",
    port: 3000,
    strictPort: true
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true
  }
});
