import { defineConfig } from "vite";

/** Bundles our own packages into one file. Packages from npm stay outside and are installed normally. */
export default defineConfig({
  ssr: { noExternal: [/^@paytriage\//] },
  build: { ssr: "src/server.ts", target: "node22", outDir: "dist" },
});
