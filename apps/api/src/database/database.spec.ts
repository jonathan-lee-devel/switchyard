import { LOCAL_DATABASE_URL, connectPostgres, databaseUrl, redactPassword } from './database.js';

describe('databaseUrl', () => {
  it('uses DATABASE_URL when it is set', () => {
    expect(databaseUrl({ DATABASE_URL: 'postgres://db/app', NODE_ENV: 'production' })).toBe(
      'postgres://db/app',
    );
  });

  it('falls back to the local development database outside production', () => {
    expect(databaseUrl({})).toBe(LOCAL_DATABASE_URL);
    expect(databaseUrl({ NODE_ENV: 'development' })).toBe(LOCAL_DATABASE_URL);
  });

  it('refuses to guess in production', () => {
    expect(() => databaseUrl({ NODE_ENV: 'production' })).toThrow('DATABASE_URL is not set.');
  });
});

describe('connectPostgres', () => {
  it('says how to start the local database when it is not running', async () => {
    // Nothing listens on port 1, so the connection is refused at once.
    const url = 'postgres://switchyard:secret@127.0.0.1:1/switchyard';

    await expect(connectPostgres(url)).rejects.toThrow(
      'Could not reach Postgres at postgres://switchyard:****@127.0.0.1:1/switchyard.',
    );
  });
});

describe('redactPassword', () => {
  it('hides the password and keeps the rest', () => {
    expect(redactPassword('postgresql://postgres:hunter2@db.internal:5432/railway')).toBe(
      'postgresql://postgres:****@db.internal:5432/railway',
    );
    expect(redactPassword('postgres://localhost/app')).toBe('postgres://localhost/app');
  });
});
