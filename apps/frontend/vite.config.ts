import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const target = process.env.BACKEND_URL ?? "http://localhost:8080";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/health": target,
      "/ready": target,
      "/metrics": target,
      "/v1": target
    }
  }
});
