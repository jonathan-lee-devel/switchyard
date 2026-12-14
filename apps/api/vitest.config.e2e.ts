import { defineConfig } from 'vitest/config';
import { TEST_ADMIN } from './test/test-admin.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['test/**/*.e2e-spec.ts'],
    env: { ADMIN_EMAIL: TEST_ADMIN.email, ADMIN_PASSWORD: TEST_ADMIN.password },
  },
});
