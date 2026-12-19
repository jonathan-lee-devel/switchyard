/** A place an app runs, such as staging. Every flag keeps its own state in each one. */
export interface EnvironmentDto {
  /** Stable identifier used in URLs and SDK keys, such as `production`. */
  key: string;
  name: string;
  /** Changes here reach real users, so the admin marks them and asks for more care. */
  production: boolean;
}

/** Body of `POST /api/environments`. */
export interface CreateEnvironmentDto {
  /** Permanent: apps connect by it, so it cannot change once the environment exists. */
  key: string;
  name: string;
  production: boolean;
  /**
   * An environment whose flag states the new one starts with: each flag's on/off, kill
   * switch and strategy. Null starts every flag off.
   */
  copyFrom: string | null;
}

/**
 * Environment keys, like flag keys: lowercase letters, digits and single dashes,
 * starting with a letter.
 */
export const ENVIRONMENT_KEY_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/**
 * Where apps used to subscribe to an environment's flags, before SDK keys.
 *
 * @deprecated The API no longer serves this path. Apps connect to `SDK_STREAM_PATH` with
 * one of the environment's SDK keys, which picks the environment. Kept until the admin's
 * Environments page stops showing it.
 */
export function environmentStreamPath(key: string): string {
  return `/api/environments/${encodeURIComponent(key)}/stream`;
}
