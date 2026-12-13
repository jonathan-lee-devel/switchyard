import { Injectable } from '@nestjs/common';
import { HealthStatus, type HealthResponseDto } from '@switchyard/common';

@Injectable()
export class HealthService {
  check(): HealthResponseDto {
    return {
      status: HealthStatus.Ok,
      service: 'api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}
