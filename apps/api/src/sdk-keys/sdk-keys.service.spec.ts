import { PGlite } from '@electric-sql/pglite';
import { NotFoundException } from '@nestjs/common';
import { SDK_KEY_PATTERN, type SdkKeyDto } from '@jdevel/switchyard-common';
import { eq } from 'drizzle-orm';
import { firstValueFrom } from 'rxjs';
import { createTestDatabase } from '../../test/test-database.js';
import type { Database } from '../database/database.js';
import { sdkKeys } from '../database/schema.js';
import { EnvironmentsService } from '../environments/environments.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { LAST_USED_PRECISION_MS, SdkKeysService, generateSdkKey } from './sdk-keys.service.js';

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
  let projects: ProjectsService;
  let service: SdkKeysService;

  beforeEach(async () => {
    client = new PGlite();
    db = await createTestDatabase(client);
    environments = new EnvironmentsService(db);
    projects = new ProjectsService(db);
    service = new SdkKeysService(db);
    await projects.create({ key: 'web', name: 'Web' });
    await projects.create({ key: 'mobile', name: 'Mobile' });
  });

  afterEach(() => client.close());

  /** Gives a key another creation time. */
  async function dated(id: string, iso: string): Promise<void> {
    await db
      .update(sdkKeys)
      .set({ createdAt: new Date(iso) })
      .where(eq(sdkKeys.id, id));
  }

  /** When the first staging key was last used. */
  async function lastUsed(): Promise<string | null | undefined> {
    return (await service.list('web', 'staging'))[0]?.lastUsedAt;
  }

  describe('create', () => {
    it('issues a key for the environment, never used yet', async () => {
      const created = await service.create('web', 'staging', { name: 'Web app' });

      expect(created).toEqual({
        id: expect.stringMatching(/^[0-9a-f]{16}$/),
        project: 'web',
        environment: 'staging',
        name: 'Web app',
        key: expect.stringMatching(SDK_KEY_PATTERN),
        createdAt: expect.any(String),
        lastUsedAt: null,
      } satisfies SdkKeyDto);
      expect(created.key).toContain(`_${created.id}_`);
    });

    it('refuses an environment that does not exist, and stores nothing', async () => {
      await expect(service.create('web', 'qa', { name: 'Web app' })).rejects.toThrow(
        new NotFoundException('The project "web" has no environment "qa".'),
      );
      expect(await db.select().from(sdkKeys)).toEqual([]);
    });
  });

  describe('list', () => {
    it("lists only the environment's keys, oldest first, with the whole key each time", async () => {
      const newer = await service.create('web', 'staging', { name: 'Web app' });
      const older = await service.create('web', 'staging', { name: 'Mobile app' });
      await service.create('web', 'production', { name: 'Web app' });
      // Set apart: PGlite's clock has millisecond precision, so keys created back to back
      // can share a creation time. Inserted second, `older` proves the order is by time.
      await dated(newer.id, '2026-12-19T10:00:00.000Z');
      await dated(older.id, '2026-12-18T10:00:00.000Z');

      expect(await service.list('web', 'staging')).toEqual([
        { ...older, createdAt: '2026-12-18T10:00:00.000Z' },
        { ...newer, createdAt: '2026-12-19T10:00:00.000Z' },
      ]);
    });

    it('is empty for an environment without keys', async () => {
      expect(await service.list('web', 'development')).toEqual([]);
    });

    it('refuses an environment that does not exist', async () => {
      await expect(service.list('web', 'qa')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findForAuth', () => {
    it('reads the key and its environment by id', async () => {
      const created = await service.create('web', 'staging', { name: 'Web app' });

      expect(await service.findForAuth(created.id)).toEqual({
        id: created.id,
        key: created.key,
        project: 'web',
        environment: 'staging',
      });
    });

    it('is undefined for a key that is unknown or revoked', async () => {
      const created = await service.create('web', 'staging', { name: 'Web app' });
      await service.revoke('web', 'staging', created.id);

      expect(await service.findForAuth(created.id)).toBeUndefined();
      expect(await service.findForAuth('0123456789abcdef')).toBeUndefined();
    });
  });

  describe('touch', () => {
    it('records the first use, then at most one a minute', async () => {
      const { id } = await service.create('web', 'staging', { name: 'Web app' });
      const first = new Date('2026-12-19T10:00:00.000Z');

      await service.touch(id, first);
      expect(await lastUsed()).toBe(first.toISOString());

      await service.touch(id, new Date(first.getTime() + LAST_USED_PRECISION_MS));
      expect(await lastUsed()).toBe(first.toISOString());

      const later = new Date(first.getTime() + LAST_USED_PRECISION_MS + 1);
      await service.touch(id, later);
      expect(await lastUsed()).toBe(later.toISOString());
    });

    it('does nothing for a key that is gone', async () => {
      await expect(service.touch('0123456789abcdef')).resolves.toBeUndefined();
    });
  });

  describe('revocationOf', () => {
    it("emits once when the key is revoked, and not for another key's revocation", async () => {
      const watched = await service.create('web', 'staging', { name: 'Web app' });
      const other = await service.create('web', 'staging', { name: 'Mobile app' });
      const emitted = vi.fn<() => void>();
      const completed = vi.fn<() => void>();
      service.revocationOf(watched.id).subscribe({ next: emitted, complete: completed });

      await service.revoke('web', 'staging', other.id);
      expect(emitted).not.toHaveBeenCalled();

      await service.revoke('web', 'staging', watched.id);
      expect(emitted).toHaveBeenCalledTimes(1);
      expect(completed).toHaveBeenCalled();
    });

    it('emits at once for a key that is already gone', async () => {
      const created = await service.create('web', 'staging', { name: 'Web app' });
      await service.revoke('web', 'staging', created.id);

      await expect(firstValueFrom(service.revocationOf(created.id))).resolves.toBeUndefined();
    });

    it("emits when the key's environment is deleted before it checks", async () => {
      const created = await service.create('web', 'staging', { name: 'Web app' });
      await environments.remove('web', 'staging');

      await expect(firstValueFrom(service.revocationOf(created.id))).resolves.toBeUndefined();
    });
  });

  describe('revoke', () => {
    it('deletes the key and says so on revoked$', async () => {
      const kept = await service.create('web', 'staging', { name: 'Web app' });
      const revoked = await service.create('web', 'staging', { name: 'Old web app' });
      const announced = firstValueFrom(service.revoked$);

      await service.revoke('web', 'staging', revoked.id);

      expect(await announced).toBe(revoked.id);
      expect(await service.list('web', 'staging')).toEqual([kept]);
    });

    it("refuses a key that is unknown or another environment's, and announces nothing", async () => {
      const production = await service.create('web', 'production', { name: 'Web app' });
      const announced = vi.fn<(id: string) => void>();
      service.revoked$.subscribe(announced);

      await expect(service.revoke('web', 'staging', production.id)).rejects.toThrow(
        new NotFoundException(`The environment "staging" has no SDK key "${production.id}".`),
      );
      await expect(service.revoke('web', 'staging', '0123456789abcdef')).rejects.toThrow(
        NotFoundException,
      );
      expect(announced).not.toHaveBeenCalled();
      expect(await service.list('web', 'production')).toEqual([production]);
    });
  });

  describe('projects', () => {
    it("keeps each project's keys apart, even in environments of the same key", async () => {
      const web = await service.create('web', 'staging', { name: 'Web app' });
      const mobile = await service.create('mobile', 'staging', { name: 'Mobile app' });

      expect(await service.list('web', 'staging')).toEqual([web]);
      expect(await service.list('mobile', 'staging')).toEqual([mobile]);
      await expect(service.revoke('web', 'staging', mobile.id)).rejects.toThrow(NotFoundException);
      expect(await service.findForAuth(mobile.id)).toMatchObject({ project: 'mobile' });
    });

    it('answers not found for a project that does not exist', async () => {
      const noProject = new NotFoundException('There is no project "nope".');

      await expect(service.list('nope', 'staging')).rejects.toThrow(noProject);
      await expect(service.create('nope', 'staging', { name: 'Web app' })).rejects.toThrow(
        noProject,
      );
      await expect(service.revoke('nope', 'staging', '0123456789abcdef')).rejects.toThrow(
        noProject,
      );
    });

    it("deletes a project's keys with it, and emits their revocation", async () => {
      const web = await service.create('web', 'staging', { name: 'Web app' });
      const mobile = await service.create('mobile', 'staging', { name: 'Mobile app' });

      await projects.remove('web');

      await expect(firstValueFrom(service.revocationOf(web.id))).resolves.toBeUndefined();
      expect((await db.select().from(sdkKeys)).map((row) => row.id)).toEqual([mobile.id]);
    });
  });

  it("deletes an environment's keys with it, and only those", async () => {
    await service.create('web', 'staging', { name: 'Web app' });
    const production = await service.create('web', 'production', { name: 'Web app' });

    await environments.remove('web', 'staging');

    expect((await db.select().from(sdkKeys)).map((row) => row.id)).toEqual([production.id]);
  });
});
