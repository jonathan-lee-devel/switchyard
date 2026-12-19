import { randomUUID } from 'node:crypto';
import type { MfaState } from '@nestjs/authentication';
import type { FlagStrategyDto, FlagType, FlagValue } from '@switchyard/common';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

/** Places apps run, such as staging. Seeded by the first migration. */
export const environments = pgTable('environments', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  production: boolean('production').notNull().default(false),
  /** Display order, lowest first. */
  position: integer('position').notNull(),
});

export const flags = pgTable('flags', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  type: text('type').$type<FlagType>().notNull(),
  /** Every value the flag can serve; the first is its off value. */
  values: jsonb('values').$type<FlagValue[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});

/**
 * A flag's state in one environment. A flag is in the environments it has a row for,
 * and in at least one.
 */
export const flagStates = pgTable(
  'flag_states',
  {
    flagKey: text('flag_key')
      .notNull()
      .references(() => flags.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    environmentKey: text('environment_key')
      .notNull()
      .references(() => environments.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    enabled: boolean('enabled').notNull().default(false),
    killedAt: timestamp('killed_at', { withTimezone: true }),
    /** Validated on the way in, so it always holds a `FlagStrategyDto`. */
    strategy: jsonb('strategy').$type<FlagStrategyDto>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.flagKey, table.environmentKey] })],
);

/**
 * Keys apps' SDKs connect with, each reading one environment's flags. The key itself is
 * stored, not only its hash: SDK keys ship inside apps, so they are public, and the admin
 * can show one again. Deleting a row revokes the key.
 */
export const sdkKeys = pgTable(
  'sdk_keys',
  {
    /** The key's public id: the middle part of `sysdk_<id>_<secret>`. */
    id: text('id').primaryKey(),
    environmentKey: text('environment_key')
      .notNull()
      .references(() => environments.key, { onDelete: 'cascade', onUpdate: 'cascade' }),
    name: text('name').notNull(),
    key: text('key').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Last time an app connected with the key, updated at most once a minute. */
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [index('sdk_keys_environment_key_idx').on(table.environmentKey)],
);

/** People who can sign in to the admin portal. */
export const users = pgTable('users', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => randomUUID()),
  /** Stored lower-case, so signing in ignores case. */
  email: text('email').notNull().unique(),
  /** Self-describing scrypt hash from `PasswordHasher`. */
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Signed-in browsers, for `@nestjs/authentication`'s session cookies. `user_id` has no
 * foreign key: the session store is written to the package's contract, which saves
 * sessions for any user id, and a session whose user is gone simply stops working.
 */
export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the cookie's token. The token itself is never stored. */
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    /** Absolute expiry: activity never extends a session past it. */
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** Last activity, for the idle timeout. */
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull(),
    mfa: text('mfa').$type<MfaState>(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
  },
  (table) => [
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
);
