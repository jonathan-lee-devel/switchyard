import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import type { HealthResponseDto } from '@switchyard/common';
import { HealthService } from './health.service.js';

// Open to Railway's health checks and the docs site's footer.
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  getHealth(): HealthResponseDto {
    return this.healthService.check();
  }
}
