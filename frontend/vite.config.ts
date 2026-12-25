import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // Loopback only by default, so the dev server (and its /api proxy to the
    // backend) is not reachable from the LAN. Docker sets VITE_DEV_HOST=0.0.0.0
    // inside the container, where the published port is loopback-only.
    host: process.env.VITE_DEV_HOST || "localhost",
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_API_BASE_URL || "http://localhost:8000",
        changeOrigin: true,
      },
      "/health": {
        target: process.env.VITE_API_BASE_URL || "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    exclude: ["e2e/**", "node_modules/**", "dist/**", "dist-site/**"],
    setupFiles: "./src/test/setup.ts",
    // Node 25+ has its own localStorage global that hides jsdom's; turn it off (Node 22+ accepts the flag).
    poolOptions: { forks: { execArgv: ["--no-experimental-webstorage"] }, threads: { execArgv: ["--no-experimental-webstorage"] } },
  },
});
