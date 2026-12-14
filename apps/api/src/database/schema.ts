import type { FlagStrategyDto, FlagType, FlagValue } from '@switchyard/common';
import { boolean, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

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

/** A flag's state in one environment. Every flag has a row for every environment. */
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
