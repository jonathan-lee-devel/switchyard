import { Controller, Get } from '@nestjs/common';
import type { EnvironmentDto } from '@switchyard/common';
import { EnvironmentsService } from './environments.service.js';

@Controller('environments')
export class EnvironmentsController {
  constructor(private readonly environmentsService: EnvironmentsService) {}

  @Get()
  list(): Promise<EnvironmentDto[]> {
    return this.environmentsService.list();
  }
}
