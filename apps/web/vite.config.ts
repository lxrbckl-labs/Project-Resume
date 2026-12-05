import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const target = process.env.SERVER_URL ?? "http://localhost:3400";
const version = (
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    version?: string;
  }
).version;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(version ?? "0.0.0") },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 5400,
    proxy: {
      "/api": target,
      "/mcp": target,
      "^/r/": target,
      "/uploads": target,
      "/fonts": target,
      "/agents.txt": target,
    },
  },
});
