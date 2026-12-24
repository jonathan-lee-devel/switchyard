import type { FlagStrategyDto, FlagStrategyInputDto } from '../flags/flag.dto.js';

/**
 * Something a project's app knows about each of its users, such as a JWT claim or a profile
 * field. A project's flags can only target and bucket by the attributes it lists. The list
 * is all the API holds: users' own values stay in the app, which evaluates flags itself.
 */
export interface UserAttributeDto {
  /**
   * What the app calls it in the user it gives the SDK, such as `userId`. Case-sensitive,
   * unique within its project, and it never changes.
   */
  name: string;
  /** What it holds or where it comes from, for the admin. Can be empty. */
  description: string;
  /**
   * Values it is known to take, which the admin suggests in targeting rules. Empty when it
   * can be anything. A rule can use other values too.
   */
  values: string[];
}

/** Body of `POST /api/projects/:project/user-attributes`. */
export interface CreateUserAttributeDto {
  /** Permanent: flags and the app both refer to the attribute by it. */
  name: string;
  description: string;
  values: string[];
}

/** Body of `PATCH /api/projects/:project/user-attributes/:name`. */
export interface UpdateUserAttributeDto {
  description: string;
  values: string[];
}

/** The longest an attribute's name can be. */
export const USER_ATTRIBUTE_NAME_MAX_LENGTH = 100;

/**
 * Attribute names are the app's own, so nearly anything goes, namespaced claims such as
 * `https://example.com/plan` included. One needs a letter or digit somewhere, which rules out
 * `.` and `..`: in a URL's path those would name another resource.
 */
export const USER_ATTRIBUTE_NAME_PATTERN = /[\p{L}\p{N}]/u;

/** The attributes every new project starts with. */
export const DEFAULT_USER_ATTRIBUTES: readonly UserAttributeDto[] = [
  { name: 'userId', description: 'A stable ID for each user', values: [] },
];

/**
 * The user attributes `strategy` reads, each once: those its targeting rules check, or the
 * one a rollout or A/B test buckets by.
 */
export function strategyAttributes(strategy: FlagStrategyDto | FlagStrategyInputDto): string[] {
  switch (strategy.kind) {
    case 'everyone':
      return [];
    case 'rollout':
    case 'ab-test':
      return [strategy.bucketBy];
    default:
      // Targeting, the one kind left.
      return [...new Set(strategy.rules.map((rule) => rule.attribute))];
  }
}
