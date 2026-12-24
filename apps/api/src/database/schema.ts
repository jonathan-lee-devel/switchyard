import { randomUUID } from 'node:crypto';
import type { MfaState } from '@nestjs/authentication';
import type { FlagStrategyDto, FlagType, FlagValue } from '@jdevel/switchyard-common';
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

/**
 * Products or apps the instance serves flags to. Each owns its environments, flags, user
 * attributes and SDK keys, and deleting it deletes them all.
 */
export const projects = pgTable('projects', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

const projectKey = () =>
  text('project_key')
    .notNull()
    .references(() => projects.key, { onDelete: 'cascade', onUpdate: 'cascade' });

/**
 * What a project's app knows about its users, which its flags can target and bucket by.
 * Strategies name attributes inside `flag_states.strategy`, where no foreign key can reach,
 * so `FlagsService` and `UserAttributesService` keep the two in step.
 */
export const userAttributes = pgTable(
  'user_attributes',
  {
    projectKey: projectKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    /** Values the admin suggests in targeting rules; empty when it can be anything. */
    values: jsonb('values').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.projectKey, table.name] })],
);

/** Places a project's apps run, such as staging. New projects start with three. */
export const environments = pgTable(
  'environments',
  {
    projectKey: projectKey(),
    key: text('key').notNull(),
    name: text('name').notNull(),
    production: boolean('production').notNull().default(false),
    /** Display order within the project, lowest first. */
    position: integer('position').notNull(),
  },
  (table) => [primaryKey({ columns: [table.projectKey, table.key] })],
);

export const flags = pgTable(
  'flags',
  {
    projectKey: projectKey(),
    key: text('key').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    type: text('type').$type<FlagType>().notNull(),
    /** Every value the flag can serve; the first is its off value. */
    values: jsonb('values').$type<FlagValue[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectKey, table.key] }),
    index('flags_project_key_created_at_idx').on(table.projectKey, table.createdAt),
  ],
);

/**
 * A flag's state in one environment. A flag is in the environments it has a row for,
 * and in at least one. The foreign keys share `project_key`, so a flag only ever has
 * states in its own project's environments.
 */
export const flagStates = pgTable(
  'flag_states',
  {
    projectKey: text('project_key').notNull(),
    flagKey: text('flag_key').notNull(),
    environmentKey: text('environment_key').notNull(),
    enabled: boolean('enabled').notNull().default(false),
    killedAt: timestamp('killed_at', { withTimezone: true }),
    /** Validated on the way in, so it always holds a `FlagStrategyDto`. */
    strategy: jsonb('strategy').$type<FlagStrategyDto>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectKey, table.flagKey, table.environmentKey] }),
    foreignKey({
      name: 'flag_states_flag_fkey',
      columns: [table.projectKey, table.flagKey],
      foreignColumns: [flags.projectKey, flags.key],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
    foreignKey({
      name: 'flag_states_environment_fkey',
      columns: [table.projectKey, table.environmentKey],
      foreignColumns: [environments.projectKey, environments.key],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
    index('flag_states_environment_idx').on(table.projectKey, table.environmentKey),
  ],
);

/**
 * Keys apps' SDKs connect with, each reading one environment's flags. The key itself is
 * stored, not only its hash: SDK keys ship inside apps, so they are public, and the admin
 * can show one again. Deleting a row revokes the key.
 */
export const sdkKeys = pgTable(
  'sdk_keys',
  {
    /**
     * The key's public id: the middle part of `sysdk_<id>_<secret>`. Unique across the
     * instance, so signing in finds the key, and its project, by id alone.
     */
    id: text('id').primaryKey(),
    projectKey: text('project_key').notNull(),
    environmentKey: text('environment_key').notNull(),
    name: text('name').notNull(),
    key: text('key').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Last time an app connected with the key, updated at most once a minute. */
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'sdk_keys_environment_fkey',
      columns: [table.projectKey, table.environmentKey],
      foreignColumns: [environments.projectKey, environments.key],
    })
      .onDelete('cascade')
      .onUpdate('cascade'),
    index('sdk_keys_environment_idx').on(table.projectKey, table.environmentKey),
  ],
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
