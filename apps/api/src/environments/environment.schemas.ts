import { type CreateEnvironmentDto, ENVIRONMENT_KEY_PATTERN } from '@jdevel/switchyard-common';
import { z } from 'zod';

// Request schemas for the environments endpoints, kept in step with the DTOs in
// @jdevel/switchyard-common by `satisfies`.

/** An existing environment's key, as a path or body names it. */
export const environmentKeySchema = z.string().trim().min(1).max(64);

export const createEnvironmentSchema = z.strictObject({
  key: z
    .string()
    .max(64)
    .regex(
      ENVIRONMENT_KEY_PATTERN,
      'Keys use lowercase letters, digits and dashes, starting with a letter.',
    ),
  name: z.string().trim().min(1).max(100),
  production: z.boolean().default(false),
  copyFrom: environmentKeySchema.nullable().default(null),
}) satisfies z.ZodType<CreateEnvironmentDto>;
