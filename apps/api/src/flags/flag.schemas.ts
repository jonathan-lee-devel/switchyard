import {
  type CreateFlagDto,
  FLAG_KEY_PATTERN,
  type FlagStrategyInputDto,
  FlagType,
  TargetingOperator,
  USER_ATTRIBUTE_NAME_MAX_LENGTH,
  type UpdateFlagDto,
} from '@jdevel/switchyard-common';
import { z } from 'zod';

// Request schemas for the flags endpoints. `satisfies` keeps each one in step with
// the DTO in @jdevel/switchyard-common that the admin sends.

export const flagKeySchema = z
  .string()
  .max(64)
  .regex(
    FLAG_KEY_PATTERN,
    'Keys use lowercase letters, digits and dashes, starting with a letter.',
  );

const environmentKeySchema = z.string().trim().min(1).max(64);
const flagValueSchema = z.union([z.boolean(), z.string().trim().min(1).max(500)]);
const timeSchema = z.iso.datetime({ offset: true });
// Whether the project has the attribute is up to FlagsService, which can look.
const attributeSchema = z.string().trim().min(1).max(USER_ATTRIBUTE_NAME_MAX_LENGTH);

/** A variant flag's values: at least two, all different, control first. */
const variantValuesSchema = z
  .array(z.string().trim().min(1).max(500))
  .min(2)
  .max(26)
  .refine((values) => new Set(values).size === values.length, 'Each value must be different.');

const everyoneSchema = z.strictObject({ kind: z.literal('everyone'), serve: flagValueSchema });

const rolloutSchema = z
  .strictObject({
    kind: z.literal('rollout'),
    serve: flagValueSchema,
    steps: z
      .array(z.strictObject({ percentage: z.int().min(1).max(100), startsAt: timeSchema }))
      .min(1)
      .max(20),
    bucketBy: attributeSchema,
  })
  .refine(
    ({ steps }) =>
      steps.every((step, i) => {
        const before = steps[i - 1];
        return (
          !before ||
          (step.percentage > before.percentage &&
            Date.parse(step.startsAt) > Date.parse(before.startsAt))
        );
      }),
    {
      message: 'Each step needs a higher percentage and a later start than the one before.',
      path: ['steps'],
    },
  );

const abTestSchema = z
  .strictObject({
    kind: z.literal('ab-test'),
    variants: z
      .array(z.strictObject({ value: flagValueSchema, weight: z.int().min(0).max(100) }))
      .min(2)
      .max(26),
    bucketBy: attributeSchema,
    startedAt: timeSchema,
  })
  .refine(({ variants }) => variants.reduce((sum, variant) => sum + variant.weight, 0) === 100, {
    message: 'Variant weights must add up to 100.',
    path: ['variants'],
  });

const targetingSchema = z.strictObject({
  kind: z.literal('targeting'),
  rules: z
    .array(
      z.strictObject({
        attribute: attributeSchema,
        operator: z.enum(TargetingOperator),
        values: z.array(z.string().trim().min(1).max(500)).min(1).max(100),
        serve: flagValueSchema,
      }),
    )
    .min(1)
    .max(50),
  fallthrough: flagValueSchema,
});

export const strategySchema = z.discriminatedUnion('kind', [
  everyoneSchema,
  rolloutSchema,
  abTestSchema,
  targetingSchema,
]) satisfies z.ZodType<FlagStrategyInputDto>;

export const createFlagSchema = z
  .strictObject({
    key: flagKeySchema,
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(1000).default(''),
    type: z.enum(FlagType),
    values: variantValuesSchema.optional(),
    enabledIn: z.array(environmentKeySchema).max(50).default([]),
  })
  .refine((body) => body.type !== FlagType.Variants || body.values !== undefined, {
    message: 'A variant flag needs its values.',
    path: ['values'],
  }) satisfies z.ZodType<CreateFlagDto>;

export const updateFlagSchema = z.strictObject({
  environment: environmentKeySchema,
  enabled: z.boolean().optional(),
  killed: z.boolean().optional(),
  strategy: strategySchema.optional(),
  paused: z.boolean().optional(),
  values: variantValuesSchema.optional(),
}) satisfies z.ZodType<UpdateFlagDto>;
