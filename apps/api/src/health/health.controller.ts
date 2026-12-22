import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import type { HealthResponseDto } from '@jdevel/switchyard-common';
import { HealthService } from './health.service.js';

// Open to Railway's health checks and the docs site's footer, which polls it, and cheap
// enough to leave out of the rate limits.
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  getHealth(): HealthResponseDto {
    return this.healthService.check();
  }
}
