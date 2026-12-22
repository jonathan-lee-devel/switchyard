import type { NestNodeApplication } from '@nestjs/platform-node';
import { HealthStatus, type HealthResponseDto } from '@jdevel/switchyard-common';
import { createTestApp } from './test-app.js';

describe('API (e2e)', () => {
  let app: NestNodeApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  it('GET /api/health', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      status: HealthStatus.Ok,
      service: 'api',
    } satisfies Partial<HealthResponseDto>);
  });

  afterEach(async () => {
    await app.close();
  });
});
