import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import type { CreateEnvironmentDto, EnvironmentDto } from '@jdevel/switchyard-common';
import { ProjectKey } from '../projects/project.schemas.js';
import { createEnvironmentSchema, environmentKeySchema } from './environment.schemas.js';
import { EnvironmentsService } from './environments.service.js';

/** A project's environments. */
@Controller('projects/:project/environments')
export class EnvironmentsController {
  constructor(private readonly environmentsService: EnvironmentsService) {}

  @Get()
  list(@ProjectKey() project: string): Promise<EnvironmentDto[]> {
    return this.environmentsService.list(project);
  }

  @Post()
  create(
    @ProjectKey() project: string,
    @Body({ schema: createEnvironmentSchema }) body: CreateEnvironmentDto,
  ): Promise<EnvironmentDto> {
    return this.environmentsService.create(project, body);
  }

  @Delete(':key')
  @HttpCode(204)
  remove(
    @ProjectKey() project: string,
    @Param('key', { schema: environmentKeySchema }) key: string,
  ): Promise<void> {
    return this.environmentsService.remove(project, key);
  }
}
