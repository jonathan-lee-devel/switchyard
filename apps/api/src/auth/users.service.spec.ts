import { PGlite } from '@electric-sql/pglite';
import { PasswordHasher } from '@nestjs/authentication';
import { createTestDatabase } from '../../test/test-database.js';
import type { Database } from '../database/database.js';
import { users } from '../database/schema.js';
import { UsersService } from './users.service.js';

const ADMIN = { ADMIN_EMAIL: 'Admin@Example.com', ADMIN_PASSWORD: 'correct horse battery staple' };

describe('UsersService', () => {
  let client: PGlite;
  let db: Database;
  let service: UsersService;

  beforeEach(async () => {
    client = new PGlite();
    db = await createTestDatabase(client);
    service = new UsersService(db, new PasswordHasher({ logN: 10 }));
    vi.spyOn(service['logger'], 'log').mockImplementation(() => undefined);
  });

  afterEach(() => client.close());

  describe('createFirstAdmin', () => {
    it('creates the first admin from the environment, with the email lower-cased', async () => {
      const admin = await service.createFirstAdmin(ADMIN);

      expect(admin).toEqual({ id: expect.any(String), email: 'admin@example.com' });
      expect(await service.verify('admin@example.com', ADMIN.ADMIN_PASSWORD)).toEqual(admin);
    });

    it('ignores the environment once anyone has an account', async () => {
      await service.createFirstAdmin(ADMIN);

      const again = await service.createFirstAdmin({
        ADMIN_EMAIL: 'other@example.com',
        ADMIN_PASSWORD: 'another long password',
      });

      expect(again).toBeNull();
      expect(await service.verify('other@example.com', 'another long password')).toBeNull();
    });

    it('creates no one, and warns, without the variables', async () => {
      const warn = vi.spyOn(service['logger'], 'warn').mockImplementation(() => undefined);

      expect(await service.createFirstAdmin({})).toBeNull();
      expect(await service.hasUsers()).toBe(false);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('ADMIN_EMAIL and ADMIN_PASSWORD'));
    });

    it('stops startup for a short password or an invalid email', async () => {
      await expect(service.createFirstAdmin({ ...ADMIN, ADMIN_PASSWORD: 'short' })).rejects.toThrow(
        'password: Use at least 12 characters.',
      );
      await expect(
        service.createFirstAdmin({ ...ADMIN, ADMIN_EMAIL: 'not-an-email' }),
      ).rejects.toThrow(/Could not create the first admin .*email/);
      expect(await service.hasUsers()).toBe(false);
    });
  });

  describe('verify', () => {
    beforeEach(() => service.create('admin@example.com', ADMIN.ADMIN_PASSWORD));

    it('answers null for a wrong password or an unknown email', async () => {
      expect(await service.verify('admin@example.com', 'wrong password')).toBeNull();
      expect(await service.verify('nobody@example.com', ADMIN.ADMIN_PASSWORD)).toBeNull();
    });

    it('rehashes a password stored at an older cost', async () => {
      const storedHash = async () => (await db.select().from(users))[0]?.passwordHash;
      const stronger = new UsersService(db, new PasswordHasher({ logN: 11 }));

      expect(await storedHash()).toContain('ln=10');
      expect(await stronger.verify('admin@example.com', ADMIN.ADMIN_PASSWORD)).not.toBeNull();
      expect(await storedHash()).toContain('ln=11');
    });
  });
});
