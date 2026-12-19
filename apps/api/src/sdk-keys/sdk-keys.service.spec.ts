import { PGlite } from '@electric-sql/pglite';
import { NotFoundException } from '@nestjs/common';
import { SDK_KEY_PATTERN, type SdkKeyDto } from '@switchyard/common';
import { firstValueFrom } from 'rxjs';
import { createTestDatabase } from '../../test/test-database.js';
import type { Database } from '../database/database.js';
import { sdkKeys } from '../database/schema.js';
import { EnvironmentsService } from '../environments/environments.service.js';
import { SdkKeysService, generateSdkKey } from './sdk-keys.service.js';

describe('generateSdkKey', () => {
  it('makes a sysdk key whose middle part is its id', () => {
    const { id, key } = generateSdkKey();

    expect(key).toMatch(SDK_KEY_PATTERN);
    expect(key.split('_')[1]).toBe(id);
  });

  it('never makes the same key twice', () => {
    const keys = new Set(Array.from({ length: 100 }, () => generateSdkKey().key));

    expect(keys.size).toBe(100);
  });
});

describe('SdkKeysService', () => {
  let client: PGlite;
  let db: Database;
  let environments: EnvironmentsService;
  let service: SdkKeysService;

  beforeEach(async () => {
    client = new PGlite();
    db = await createTestDatabase(client);
    environments = new EnvironmentsService(db);
    service = new SdkKeysService(db, environments);
  });

  afterEach(() => client.close());

  describe('create', () => {
    it('issues a key for the environment, never used yet', async () => {
      const created = await service.create('staging', { name: 'Web app' });

      expect(created).toEqual({
        id: expect.stringMatching(/^[0-9a-f]{16}$/),
        environment: 'staging',
        name: 'Web app',
        key: expect.stringMatching(SDK_KEY_PATTERN),
        createdAt: expect.any(String),
        lastUsedAt: null,
      } satisfies SdkKeyDto);
      expect(created.key).toContain(`_${created.id}_`);
    });

    it('refuses an environment that does not exist, and stores nothing', async () => {
      await expect(service.create('qa', { name: 'Web app' })).rejects.toThrow(
        new NotFoundException('There is no environment "qa".'),
      );
      expect(await db.select().from(sdkKeys)).toEqual([]);
    });
  });

  describe('list', () => {
    it("lists only the environment's keys, oldest first, with the whole key each time", async () => {
      const first = await service.create('staging', { name: 'Web app' });
      const second = await service.create('staging', { name: 'Mobile app' });
      await service.create('production', { name: 'Web app' });

      expect(await service.list('staging')).toEqual([first, second]);
    });

    it('is empty for an environment without keys', async () => {
      expect(await service.list('development')).toEqual([]);
    });

    it('refuses an environment that does not exist', async () => {
      await expect(service.list('qa')).rejects.toThrow(NotFoundException);
    });
  });

  describe('revoke', () => {
    it('deletes the key and says so on revoked$', async () => {
      const kept = await service.create('staging', { name: 'Web app' });
      const revoked = await service.create('staging', { name: 'Old web app' });
      const announced = firstValueFrom(service.revoked$);

      await service.revoke('staging', revoked.id);

      expect(await announced).toBe(revoked.id);
      expect(await service.list('staging')).toEqual([kept]);
    });

    it("refuses a key that is unknown or another environment's, and announces nothing", async () => {
      const production = await service.create('production', { name: 'Web app' });
      const announced = vi.fn<(id: string) => void>();
      service.revoked$.subscribe(announced);

      await expect(service.revoke('staging', production.id)).rejects.toThrow(
        new NotFoundException(`The environment "staging" has no SDK key "${production.id}".`),
      );
      await expect(service.revoke('staging', '0123456789abcdef')).rejects.toThrow(
        NotFoundException,
      );
      expect(announced).not.toHaveBeenCalled();
      expect(await service.list('production')).toEqual([production]);
    });
  });

  it("deletes an environment's keys with it, and only those", async () => {
    await service.create('staging', { name: 'Web app' });
    const production = await service.create('production', { name: 'Web app' });

    await environments.remove('staging');

    expect((await db.select().from(sdkKeys)).map((row) => row.id)).toEqual([production.id]);
  });
});
