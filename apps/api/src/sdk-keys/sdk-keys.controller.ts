import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import type { CreateSdkKeyDto, SdkKeyDto } from '@jdevel/switchyard-common';
import { environmentKeySchema } from '../environments/environment.schemas.js';
import { ProjectKey } from '../projects/project.schemas.js';
import { createSdkKeySchema, sdkKeyIdSchema } from './sdk-key.schemas.js';
import { SdkKeysService } from './sdk-keys.service.js';

/**
 * The admin's view of an environment's SDK keys. Like every admin route it needs a
 * signed-in admin; the keys themselves sign apps in on the SDK routes only.
 */
@Controller('projects/:project/environments/:environment/sdk-keys')
export class SdkKeysController {
  constructor(private readonly sdkKeysService: SdkKeysService) {}

  @Get()
  list(
    @ProjectKey() project: string,
    @Param('environment', { schema: environmentKeySchema }) environment: string,
  ): Promise<SdkKeyDto[]> {
    return this.sdkKeysService.list(project, environment);
  }

  @Post()
  create(
    @ProjectKey() project: string,
    @Param('environment', { schema: environmentKeySchema }) environment: string,
    @Body({ schema: createSdkKeySchema }) body: CreateSdkKeyDto,
  ): Promise<SdkKeyDto> {
    return this.sdkKeysService.create(project, environment, body);
  }

  /** Revokes the key: apps using it are refused from now on, and its open streams end. */
  @Delete(':id')
  @HttpCode(204)
  revoke(
    @ProjectKey() project: string,
    @Param('environment', { schema: environmentKeySchema }) environment: string,
    @Param('id', { schema: sdkKeyIdSchema }) id: string,
  ): Promise<void> {
    return this.sdkKeysService.revoke(project, environment, id);
  }
}
