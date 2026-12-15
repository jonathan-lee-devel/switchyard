/** Postgres error 23505, which Drizzle wraps as the cause of its own error. */
export function isUniqueViolation(error: unknown): boolean {
  for (
    let current = error;
    current instanceof Object;
    current = (current as { cause?: unknown }).cause
  ) {
    if ('code' in current && current.code === '23505') {
      return true;
    }
  }
  return false;
}
