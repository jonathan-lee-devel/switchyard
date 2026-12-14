/**
 * The first admin of every e2e app. `vitest.config.e2e.ts` passes these to the API as
 * `ADMIN_EMAIL` and `ADMIN_PASSWORD`, so the app creates the account as in production.
 */
export const TEST_ADMIN = {
  email: 'admin@example.com',
  password: 'correct horse battery staple',
} as const;
