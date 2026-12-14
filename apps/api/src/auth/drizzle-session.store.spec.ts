import { PGlite } from '@electric-sql/pglite';
import { AuthenticationStorage, type SessionRecord } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { createTestDatabase } from '../../test/test-database.js';
import type { Database } from '../database/database.js';
import { users } from '../database/schema.js';
import { DrizzleSessionStore } from './drizzle-session.store.js';

describe('DrizzleSessionStore', () => {
  const clients: PGlite[] = [];

  async function freshStore(): Promise<{ db: Database; store: DrizzleSessionStore }> {
    const client = new PGlite();
    clients.push(client);
    const db = await createTestDatabase(client);
    return { db, store: new DrizzleSessionStore(db, new AuthenticationStorage()) };
  }

  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
  });

  // The rules every session store must keep, from @nestjs/authentication itself.
  const cases = authenticationStoreContract(
    async () => ({ sessions: (await freshStore()).store }),
    { contracts: ['sessions'], concurrent: true },
  );
  it.each(cases)('$name', async (contractCase) => {
    await expect(contractCase.run()).resolves.toBeUndefined();
  });

  it('reads the user with the session', async () => {
    const { db, store } = await freshStore();
    const [user] = await db
      .insert(users)
      .values({ email: 'admin@example.com', passwordHash: 'unused' })
      .returning({ id: users.id, email: users.email });
    const now = new Date();
    const session: SessionRecord = {
      id: 'session-id',
      userId: user.id,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60_000),
      lastActiveAt: now,
    };
    await store.createSession(session);

    expect(await store.getSession(session.id)).toEqual({ ...session, extra: { user } });
  });

  it('reads a session whose user is gone without one, which ends it', async () => {
    const { store } = await freshStore();
    const now = new Date();
    await store.createSession({
      id: 'orphan',
      userId: 'deleted-user',
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60_000),
      lastActiveAt: now,
    });

    expect((await store.getSession('orphan'))?.extra).toBeUndefined();
  });
});
