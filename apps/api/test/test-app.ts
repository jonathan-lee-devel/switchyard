import { Test } from '@nestjs/testing';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseConnector } from '../src/database/database.module.js';
import { createTestDatabase } from './test-database.js';

class TestDatabaseConnector extends DatabaseConnector {
  override connect() {
    return createTestDatabase();
  }
}

/** The whole API, set up as in production but on a fresh in-process Postgres. */
export async function createTestApp(): Promise<NestNodeApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DatabaseConnector)
    .useClass(TestDatabaseConnector)
    .compile();

  const app = moduleFixture.createNestApplication<NestNodeApplication>(new NodeAdapter());
  configureApp(app);
  await app.init();
  return app;
}
