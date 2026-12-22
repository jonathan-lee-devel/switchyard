import { Injectable, Logger } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { UserDto } from '@jdevel/switchyard-common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../database/database.js';
import { users } from '../database/schema.js';
import { newUserSchema } from './auth.schemas.js';

/** Emails are stored lower-case and compared that way. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** Adds a user. The email must be valid and unused, the password long enough. */
  async create(email: string, password: string): Promise<UserDto> {
    const input = newUserSchema.parse({ email: normalizeEmail(email), password });
    const [user] = await this.db
      .insert(users)
      .values({ email: input.email, passwordHash: await this.passwordHasher.hash(input.password) })
      .returning({ id: users.id, email: users.email });
    return user;
  }

  /**
   * The user with this email and password, or `null`. An unknown email takes as long
   * as a wrong password, so the answer's timing doesn't say which emails have accounts.
   */
  async verify(email: string, password: string): Promise<UserDto | null> {
    const [found] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, normalizeEmail(email)));
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);
    if (!valid || !found) {
      return null;
    }
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.db
        .update(users)
        .set({ passwordHash: await this.passwordHasher.hash(password) })
        .where(eq(users.id, found.id));
    }
    return { id: found.id, email: found.email };
  }

  async hasUsers(): Promise<boolean> {
    const [any] = await this.db.select({ id: users.id }).from(users).limit(1);
    return any !== undefined;
  }

  /**
   * Creates the first account from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when there is
   * none yet. Once an account exists the variables are ignored, so changing them
   * later changes nothing. Throws on an invalid email or a short password, so a
   * mistake stops startup rather than leaving an instance no one can sign in to.
   */
  async createFirstAdmin(env: NodeJS.ProcessEnv = process.env): Promise<UserDto | null> {
    if (await this.hasUsers()) {
      return null;
    }
    const email = env['ADMIN_EMAIL'];
    const password = env['ADMIN_PASSWORD'];
    if (!email || !password) {
      this.logger.warn(
        'No one can sign in yet: set ADMIN_EMAIL and ADMIN_PASSWORD and restart to create the first admin.',
      );
      return null;
    }
    try {
      const admin = await this.create(email, password);
      this.logger.log(`Created the first admin, ${admin.email}, from ADMIN_EMAIL.`);
      return admin;
    } catch (error) {
      if (error instanceof z.ZodError) {
        const reasons = error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
        throw new Error(
          `Could not create the first admin from ADMIN_EMAIL and ADMIN_PASSWORD (${reasons.join('; ')}).`,
          { cause: error },
        );
      }
      throw error;
    }
  }
}
