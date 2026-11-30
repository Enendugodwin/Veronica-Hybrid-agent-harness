import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@veronica/contracts": r("../../packages/contracts/src/index.ts"),
      "@veronica/prompts": r("../../packages/prompts/src/index.ts"),
      "@": r("./src"),
    },
  },
  server: {
    // Bind explicitly to IPv4: Playwright (and most CI harnesses) probe 127.0.0.1,
    // while Vite's "localhost" default can resolve to ::1 only.
    host: "127.0.0.1",
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    outDir: "dist",
    sourcemap: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes("@firebase/ai")) return undefined; // stays lazy
          if (id.includes("node_modules/@firebase") || id.includes("node_modules/firebase")) {
            return "firebase";
          }
          if (id.includes("node_modules/react") || id.includes("node_modules/scheduler")) {
            return "react";
          }
          if (id.includes("node_modules/zod")) return "zod";
          return undefined;
        },
      },
    },
  },
});
