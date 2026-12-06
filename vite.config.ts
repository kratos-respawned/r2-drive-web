import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig, loadEnv, type Plugin } from "vite";

const securityHeaders = (): Plugin => {
  let apiOrigin = "";
  return {
    name: "security-headers",
    apply: "build",
    configResolved(config) {
      const apiUrl = loadEnv(config.mode, config.envDir || process.cwd(), "VITE_").VITE_API_URL;
      if (!apiUrl) {
        throw new Error(
          "VITE_API_URL must be set for a production build: the CSP needs the API origin.",
        );
      }
      apiOrigin = new URL(apiUrl).origin;
    },
    generateBundle() {
      const policy = [
        "default-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        `img-src 'self' blob: data: ${apiOrigin} https://*.r2.cloudflarestorage.com`,
        "media-src 'self' blob: data: https://*.r2.cloudflarestorage.com",
        "frame-src 'self' blob: https://*.r2.cloudflarestorage.com",
        `connect-src 'self' ${apiOrigin} https://*.r2.cloudflarestorage.com`,
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'",
        "form-action 'self'",
      ].join("; ");
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: `/*\n  Content-Security-Policy: ${policy}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n`,
      });
    },
  };
};
// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
    cloudflare(),
    securityHeaders(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
