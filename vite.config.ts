import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const hubTarget = process.env.VITE_HUB_PROXY_TARGET || "http://127.0.0.1:3100";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port: 3200,
    proxy: {
      "/api": { target: hubTarget, changeOrigin: true },
      "/healthz": { target: hubTarget, changeOrigin: true },
      "/metrics": { target: hubTarget, changeOrigin: true },
      "/sessions": { target: hubTarget, changeOrigin: true, ws: true },
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 3200,
  },
});
