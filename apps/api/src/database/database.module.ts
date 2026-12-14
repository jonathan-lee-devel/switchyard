import { Injectable, Module } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import { type Database, connectPostgres } from './database.js';

/** Opens the database. Tests override it to hand out an in-process one. */
@Injectable()
export class DatabaseConnector {
  connect(): Promise<Database> {
    return connectPostgres();
  }
}

@Module({ providers: [DatabaseConnector], exports: [DatabaseConnector] })
class DatabaseConnectorModule {}

/**
 * Registers the database for `@InjectDrizzle()` everywhere. It connects when the
 * app starts, not when this file is imported, so `DATABASE_URL` can come from
 * the environment the app runs in.
 */
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      imports: [DatabaseConnectorModule],
      inject: [DatabaseConnector],
      useFactory: async (connector: DatabaseConnector) => ({ db: await connector.connect() }),
    }),
  ],
})
export class DatabaseModule {}
