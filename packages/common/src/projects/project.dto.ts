import type { CreateEnvironmentDto, EnvironmentDto } from '../environments/environment.dto.js';

/**
 * A product or app the instance serves flags to. Each project has its own environments,
 * flags and SDK keys, and shares none of them with another.
 */
export interface ProjectDto {
  /** Stable identifier used in URLs, such as `checkout-web`. It never changes. */
  key: string;
  name: string;
  /** ISO-8601. */
  createdAt: string;
  /** The project's environments, in display order. */
  environments: EnvironmentDto[];
  /** How many flags the project has. */
  flagCount: number;
  /** How many SDK keys the project's environments have between them. */
  sdkKeyCount: number;
}

/** Body of `POST /api/projects`. */
export interface CreateProjectDto {
  /** Permanent: admin URLs name the project by it, so it cannot change. */
  key: string;
  name: string;
}

/** Body of `PATCH /api/projects/:project`. */
export interface UpdateProjectDto {
  name: string;
}

/**
 * Project keys, like environment and flag keys: lowercase letters, digits and single
 * dashes, starting with a letter.
 */
export const PROJECT_KEY_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** The environments every new project starts with, in display order. */
export const DEFAULT_ENVIRONMENTS: readonly Omit<CreateEnvironmentDto, 'copyFrom'>[] = [
  { key: 'development', name: 'Development', production: false },
  { key: 'staging', name: 'Staging', production: false },
  { key: 'production', name: 'Production', production: true },
];
