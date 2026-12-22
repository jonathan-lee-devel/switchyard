import type { CreateSdkKeyDto } from '@jdevel/switchyard-common';
import { z } from 'zod';

// Request schemas for the SDK key endpoints, kept in step with the DTOs in
// @jdevel/switchyard-common by `satisfies`.

/** A key's public id, as the path names it: the 16 hex digits after `sysdk_`. */
export const sdkKeyIdSchema = z.string().regex(/^[0-9a-f]{16}$/, 'That is not an SDK key id.');

export const createSdkKeySchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
}) satisfies z.ZodType<CreateSdkKeyDto>;
