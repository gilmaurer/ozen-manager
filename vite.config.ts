import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

const pkg = JSON.parse(readFileSync("./package.json", "utf-8")) as {
  version: string;
};

// https://vite.dev/config/
export default defineConfig(async ({ command, mode }) => {
  // `--mode web` builds the website; anything else is the Tauri desktop app.
  // See src/platform/README.md.
  const isWeb = mode === "web";

  if (isWeb && command === "build") {
    const env = loadEnv(mode, ".");
    if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
      throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set");
    }
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@platform": fileURLToPath(
          new URL(`./src/platform/${isWeb ? "web" : "desktop"}`, import.meta.url),
        ),
      },
    },
    ...(isWeb
      ? { publicDir: "public-web", build: { outDir: "dist-web" } }
      : {}),
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },

    // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
    //
    // 1. prevent Vite from obscuring rust errors
    clearScreen: false,
    // 2. tauri expects a fixed port, fail if that port is not available
    server: {
      port: isWeb ? 1430 : 1420,
      strictPort: true,
      host: host || false,
      hmr: host
        ? {
            protocol: "ws",
            host,
            port: 1421,
          }
        : undefined,
      watch: {
        // 3. tell Vite to ignore watching `src-tauri`
        ignored: ["**/src-tauri/**"],
      },
    },
  };
});
