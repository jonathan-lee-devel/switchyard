import {
  type CreateUserAttributeDto,
  USER_ATTRIBUTE_NAME_MAX_LENGTH,
  USER_ATTRIBUTE_NAME_PATTERN,
  type UpdateUserAttributeDto,
} from '@jdevel/switchyard-common';
import { z } from 'zod';

// Request schemas for the user attributes endpoints, kept in step with the DTOs in
// @jdevel/switchyard-common by `satisfies`.

/** An existing attribute's name, as a path gives it. */
export const userAttributeNameSchema = z.string().trim().min(1).max(USER_ATTRIBUTE_NAME_MAX_LENGTH);

const descriptionSchema = z.string().trim().max(200);

// Each as a targeting rule takes its values.
const valuesSchema = z
  .array(z.string().trim().min(1).max(500))
  .max(100)
  .refine((values) => new Set(values).size === values.length, 'Each value must be different.');

export const createUserAttributeSchema = z.strictObject({
  name: userAttributeNameSchema.regex(
    USER_ATTRIBUTE_NAME_PATTERN,
    'A name needs at least one letter or digit.',
  ),
  description: descriptionSchema.default(''),
  values: valuesSchema.default([]),
}) satisfies z.ZodType<CreateUserAttributeDto>;

export const updateUserAttributeSchema = z.strictObject({
  description: descriptionSchema,
  values: valuesSchema,
}) satisfies z.ZodType<UpdateUserAttributeDto>;
