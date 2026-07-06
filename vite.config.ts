// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
export default defineConfig({
  // @lovable.dev/vite-tanstack-config defaults the Nitro build to the `cloudflare-module`
  // preset. This app deploys to plain Node hosting, so force the standard node-server preset
  // (outputs .output/server/index.mjs, started with `node .output/server/index.mjs`).
  nitro: { preset: "node-server" },
  tanstackStart: {
    server: { entry: "server" },
  },
});
