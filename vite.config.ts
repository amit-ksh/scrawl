import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { execSync } from "node:child_process";
import { sentryVitePlugin } from "@sentry/vite-plugin";

// Release id for Sentry: the git commit being built, or "dev" outside a git checkout.
function release() {
  if (process.env.SENTRY_RELEASE) return process.env.SENTRY_RELEASE;
  try {
    return `scrawl@${execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim()}`;
  } catch {
    return process.env.VERCEL_GIT_COMMIT_SHA ? `scrawl@${process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)}` : "scrawl@dev";
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Last: uploads hidden source maps to Sentry in production builds (needs SENTRY_AUTH_TOKEN),
    // then deletes them from dist so they are never public.
    sentryVitePlugin({
      org: "amit-t2",
      project: "scrawl-frontend",
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: release() },
      telemetry: false,
    }),
  ],
  define: { __APP_RELEASE__: JSON.stringify(release()) },
  // Fixed port (keeps clear of 3000 and 8000-8050); passkeys are bound to this origin in dev.
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
