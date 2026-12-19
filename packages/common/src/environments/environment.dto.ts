/**
 * A place a project's app runs, such as staging. Each of the project's flags in it keeps
 * its own state there.
 */
export interface EnvironmentDto {
  /** Stable identifier used in URLs, such as `production`. Unique within its project. */
  key: string;
  name: string;
  /** Changes here reach real users, so the admin marks them and asks for more care. */
  production: boolean;
}

/** Body of `POST /api/projects/:project/environments`. */
export interface CreateEnvironmentDto {
  /** Permanent: apps connect by it, so it cannot change once the environment exists. */
  key: string;
  name: string;
  production: boolean;
  /**
   * An environment of the same project whose flags the new one starts with, each with
   * its on/off, kill switch and strategy. Null starts the new environment with no flags.
   */
  copyFrom: string | null;
}

/**
 * Environment keys, like flag keys: lowercase letters, digits and single dashes,
 * starting with a letter.
 */
export const ENVIRONMENT_KEY_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
