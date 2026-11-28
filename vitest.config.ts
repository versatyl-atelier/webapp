import path from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

export const DB_TESTS = "tests/db/**/*.test.ts";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    exclude: [...configDefaults.exclude, DB_TESTS],
    env: {
      LOG_LEVEL: "off",
      BETTER_AUTH_SECRET: "test-auth-secret-do-not-use-in-production",
      BETTER_AUTH_URL: "http://localhost:3000",
    },
  },
});
