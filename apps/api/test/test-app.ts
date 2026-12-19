import type { Type } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import {
  NodeAdapter,
  type NestNodeApplication,
  type NodeAdapterOptions,
} from '@nestjs/platform-node';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseConnector } from '../src/database/database.module.js';
import { TEST_ADMIN } from './test-admin.js';
import { createTestDatabase } from './test-database.js';

class TestDatabaseConnector extends DatabaseConnector {
  override connect() {
    return createTestDatabase();
  }
}

/**
 * The whole API, set up as in production but on a fresh in-process Postgres, with
 * `TEST_ADMIN` as its first admin. Passwords hash at a lower cost, to keep tests fast.
 * `controllers` adds test-only routes, under the same guards as the real ones.
 */
export async function createTestApp(
  adapterOptions: NodeAdapterOptions = {},
  { controllers = [] }: { controllers?: Type[] } = {},
): Promise<NestNodeApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule], controllers })
    .overrideProvider(DatabaseConnector)
    .useClass(TestDatabaseConnector)
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    .compile();

  const app = moduleFixture.createNestApplication<NestNodeApplication>(
    new NodeAdapter(adapterOptions),
  );
  configureApp(app);
  await app.init();
  return app;
}

/** Signs `TEST_ADMIN` in and returns the session cookie, as a `Cookie` header value. */
export async function signIn(app: NestNodeApplication): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in',
    payload: TEST_ADMIN,
  });
  if (res.statusCode !== 200) {
    throw new Error(`Signing in answered ${res.statusCode}: ${res.body}`);
  }
  return sessionCookie(res.headers['set-cookie']);
}

/** The `name=value` part of a `Set-Cookie` header. */
export function sessionCookie(setCookie: string | string[] | undefined): string {
  const header = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  if (!header) {
    throw new Error('The response set no cookie.');
  }
  return header.split(';')[0];
}

/**
 * Creates a project, with the default environments, as the admin `cookie` signs in.
 * Everything else an admin manages lives in one, under `/api/projects/:project`.
 */
export async function createProject(
  app: NestNodeApplication,
  cookie: string,
  key = 'web',
): Promise<void> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/projects',
    headers: { cookie },
    payload: { key, name: key },
  });
  if (res.statusCode !== 201) {
    throw new Error(`Creating the project answered ${res.statusCode}: ${res.body}`);
  }
}
