/** Postgres error 23505, which Drizzle wraps as the cause of its own error. */
export function isUniqueViolation(error: unknown): boolean {
  return hasCode(error, '23505');
}

/** Postgres error 23503: a row names one that does not exist, or no longer does. */
export function isForeignKeyViolation(error: unknown): boolean {
  return hasCode(error, '23503');
}

function hasCode(error: unknown, code: string): boolean {
  for (
    let current = error;
    current instanceof Object;
    current = (current as { cause?: unknown }).cause
  ) {
    if ('code' in current && current.code === code) {
      return true;
    }
  }
  return false;
}
