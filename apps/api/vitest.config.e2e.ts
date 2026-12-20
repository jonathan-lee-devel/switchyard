import { defineConfig } from 'vitest/config';
import { TEST_ADMIN } from './test/test-admin.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['test/**/*.e2e-spec.ts'],
    env: { ADMIN_EMAIL: TEST_ADMIN.email, ADMIN_PASSWORD: TEST_ADMIN.password },
    // Each file starts an in-process Postgres, migrates it and hashes the admin's
    // password with scrypt (deliberately slow): seconds on a small CI runner running
    // several files at once, past Vitest's 10s default.
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
