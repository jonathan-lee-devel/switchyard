import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import type { CreateEnvironmentDto, EnvironmentDto } from '@switchyard/common';
import { createEnvironmentSchema, environmentKeySchema } from './environment.schemas.js';
import { EnvironmentsService } from './environments.service.js';

@Controller('environments')
export class EnvironmentsController {
  constructor(private readonly environmentsService: EnvironmentsService) {}

  @Get()
  list(): Promise<EnvironmentDto[]> {
    return this.environmentsService.list();
  }

  @Post()
  create(
    @Body({ schema: createEnvironmentSchema }) body: CreateEnvironmentDto,
  ): Promise<EnvironmentDto> {
    return this.environmentsService.create(body);
  }

  @Delete(':key')
  @HttpCode(204)
  remove(@Param('key', { schema: environmentKeySchema }) key: string): Promise<void> {
    return this.environmentsService.remove(key);
  }
}
