import { configDefaults, defineConfig } from "vitest/config";

import base, { DB_TESTS } from "./vitest.config";

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    include: [DB_TESTS],
    exclude: [...configDefaults.exclude],
    setupFiles: [...(base.test?.setupFiles ?? []), "./tests/db/setup.ts"],
    fileParallelism: false,
  },
});
