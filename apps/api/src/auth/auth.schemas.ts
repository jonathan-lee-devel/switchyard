import type { SignInDto } from '@jdevel/switchyard-common';
import { z } from 'zod';

/** `PasswordHasher` refuses passwords over 4 KiB; this keeps the limit in characters well under it. */
const MAX_PASSWORD_LENGTH = 1024;

/** The shortest password an admin account may have. */
export const MIN_PASSWORD_LENGTH = 12;

// Sign-in checks only the shape: a wrong email and a malformed one get the same 401.
export const signInSchema = z.strictObject({
  email: z.string().trim().min(1).max(320),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
}) satisfies z.ZodType<SignInDto>;

/** A new account's credentials. */
export const newUserSchema = z.object({
  email: z.email(),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
    .max(MAX_PASSWORD_LENGTH),
});
