import { Controller, Get } from '@nestjs/common';
import type { HealthResponseDto } from '@switchyard/common';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  getHealth(): HealthResponseDto {
    return this.healthService.check();
  }
}
