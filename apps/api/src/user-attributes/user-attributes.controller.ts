import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type {
  CreateUserAttributeDto,
  UpdateUserAttributeDto,
  UserAttributeDto,
} from '@jdevel/switchyard-common';
import { ProjectKey } from '../projects/project.schemas.js';
import {
  createUserAttributeSchema,
  updateUserAttributeSchema,
  userAttributeNameSchema,
} from './user-attribute.schemas.js';
import { UserAttributesService } from './user-attributes.service.js';

/** The user attributes a project's flags can target and bucket by. */
@Controller('projects/:project/user-attributes')
export class UserAttributesController {
  constructor(private readonly userAttributesService: UserAttributesService) {}

  @Get()
  list(@ProjectKey() project: string): Promise<UserAttributeDto[]> {
    return this.userAttributesService.list(project);
  }

  @Post()
  create(
    @ProjectKey() project: string,
    @Body({ schema: createUserAttributeSchema }) body: CreateUserAttributeDto,
  ): Promise<UserAttributeDto> {
    return this.userAttributesService.create(project, body);
  }

  @Patch(':name')
  update(
    @ProjectKey() project: string,
    @Param('name', { schema: userAttributeNameSchema }) name: string,
    @Body({ schema: updateUserAttributeSchema }) body: UpdateUserAttributeDto,
  ): Promise<UserAttributeDto> {
    return this.userAttributesService.update(project, name, body);
  }

  /** Answers 409, naming the flags, while any still uses the attribute. */
  @Delete(':name')
  @HttpCode(204)
  remove(
    @ProjectKey() project: string,
    @Param('name', { schema: userAttributeNameSchema }) name: string,
  ): Promise<void> {
    return this.userAttributesService.remove(project, name);
  }
}
