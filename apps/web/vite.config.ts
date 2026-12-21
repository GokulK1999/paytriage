import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // In development the browser talks to one address, and Vite passes /api on to the API.
    proxy: { "/api": process.env["API_PROXY"] ?? "http://localhost:3001" },
  },
});
