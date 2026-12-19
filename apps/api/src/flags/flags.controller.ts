import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { CreateFlagDto, FlagDto, UpdateFlagDto } from '@switchyard/common';
import { environmentKeySchema } from '../environments/environment.schemas.js';
import { createFlagSchema, flagKeySchema, updateFlagSchema } from './flag.schemas.js';
import { FlagsService } from './flags.service.js';

@Controller('flags')
export class FlagsController {
  constructor(private readonly flagsService: FlagsService) {}

  @Get()
  list(): Promise<FlagDto[]> {
    return this.flagsService.list();
  }

  @Get(':key')
  get(@Param('key', { schema: flagKeySchema }) key: string): Promise<FlagDto> {
    return this.flagsService.get(key);
  }

  @Post()
  create(@Body({ schema: createFlagSchema }) body: CreateFlagDto): Promise<FlagDto> {
    return this.flagsService.create(body);
  }

  @Patch(':key')
  update(
    @Param('key', { schema: flagKeySchema }) key: string,
    @Body({ schema: updateFlagSchema }) body: UpdateFlagDto,
  ): Promise<FlagDto> {
    return this.flagsService.update(key, body);
  }

  /** Takes the flag out of one environment, and deletes it once no environment has it. */
  @Delete(':key/environments/:environment')
  @HttpCode(204)
  removeFromEnvironment(
    @Param('key', { schema: flagKeySchema }) key: string,
    @Param('environment', { schema: environmentKeySchema }) environment: string,
  ): Promise<void> {
    return this.flagsService.removeFromEnvironment(key, environment);
  }
}
