// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  vite: {
    plugins: [
      // Offline worker: caches the app's own hashed files and shows /offline.html when there is
      // no connection. Pages, API, sign-in and server calls always go to the network.
      // Registered only from src/lib/pwa.ts, and only on the published site.
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        manifest: false, // public/manifest.webmanifest
        filename: "sw.js",
        outDir: "dist/client",
        devOptions: { enabled: false },
        workbox: {
          globPatterns: ["offline.html"],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          // Push and notification-tap handlers (public/push-sw.js) run inside the generated worker.
          importScripts: ["/push-sw.js"],
          runtimeCaching: [
            {
              urlPattern: ({ request, url, sameOrigin }) =>
                request.mode === "navigate" &&
                sameOrigin &&
                !/^\/(~oauth|api\/|lovable\/|_serverFn)/.test(url.pathname),
              handler: "NetworkOnly",
              options: { precacheFallback: { fallbackURL: "/offline.html" } },
            },
            {
              urlPattern: ({ request, url, sameOrigin }) =>
                request.method === "GET" && sameOrigin && url.pathname.startsWith("/assets/"),
              handler: "CacheFirst",
              options: {
                cacheName: "static-assets",
                expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
      }),
    ],
  },
});
