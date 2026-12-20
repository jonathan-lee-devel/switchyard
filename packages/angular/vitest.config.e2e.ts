import { defineConfig } from 'vitest/config';

// The consumer test (e2e/): it packs the packages, installs them into a fresh app,
// builds it and renders a page, so its setup takes minutes rather than milliseconds.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['e2e/**/*.e2e-spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 600_000,
  },
});
