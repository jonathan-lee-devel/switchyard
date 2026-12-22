import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { CreateFlagDto, FlagDto, UpdateFlagDto } from '@jdevel/switchyard-common';
import { environmentKeySchema } from '../environments/environment.schemas.js';
import { ProjectKey } from '../projects/project.schemas.js';
import { createFlagSchema, flagKeySchema, updateFlagSchema } from './flag.schemas.js';
import { FlagsService } from './flags.service.js';

/** A project's flags. */
@Controller('projects/:project/flags')
export class FlagsController {
  constructor(private readonly flagsService: FlagsService) {}

  @Get()
  list(@ProjectKey() project: string): Promise<FlagDto[]> {
    return this.flagsService.list(project);
  }

  @Get(':key')
  get(
    @ProjectKey() project: string,
    @Param('key', { schema: flagKeySchema }) key: string,
  ): Promise<FlagDto> {
    return this.flagsService.get(project, key);
  }

  @Post()
  create(
    @ProjectKey() project: string,
    @Body({ schema: createFlagSchema }) body: CreateFlagDto,
  ): Promise<FlagDto> {
    return this.flagsService.create(project, body);
  }

  @Patch(':key')
  update(
    @ProjectKey() project: string,
    @Param('key', { schema: flagKeySchema }) key: string,
    @Body({ schema: updateFlagSchema }) body: UpdateFlagDto,
  ): Promise<FlagDto> {
    return this.flagsService.update(project, key, body);
  }

  /** Takes the flag out of one environment, and deletes it once no environment has it. */
  @Delete(':key/environments/:environment')
  @HttpCode(204)
  removeFromEnvironment(
    @ProjectKey() project: string,
    @Param('key', { schema: flagKeySchema }) key: string,
    @Param('environment', { schema: environmentKeySchema }) environment: string,
  ): Promise<void> {
    return this.flagsService.removeFromEnvironment(project, key, environment);
  }
}
