import { Test, TestingModule } from '@nestjs/testing';
import { HealthStatus } from '@jdevel/switchyard-common';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService],
    }).compile();

    controller = module.get(HealthController);
  });

  it('reports the api as ok', () => {
    const health = controller.getHealth();

    expect(health.status).toBe(HealthStatus.Ok);
    expect(health.service).toBe('api');
    expect(Number.isNaN(Date.parse(health.timestamp))).toBe(false);
    expect(health.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });
});
