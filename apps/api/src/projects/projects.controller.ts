import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import type { CreateProjectDto, ProjectDto, UpdateProjectDto } from '@jdevel/switchyard-common';
import { ProjectKey, createProjectSchema, updateProjectSchema } from './project.schemas.js';
import { ProjectsService } from './projects.service.js';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  list(): Promise<ProjectDto[]> {
    return this.projectsService.list();
  }

  /** Creates the project with the default environments. */
  @Post()
  create(@Body({ schema: createProjectSchema }) body: CreateProjectDto): Promise<ProjectDto> {
    return this.projectsService.create(body);
  }

  @Get(':project')
  get(@ProjectKey() key: string): Promise<ProjectDto> {
    return this.projectsService.get(key);
  }

  @Patch(':project')
  update(
    @ProjectKey() key: string,
    @Body({ schema: updateProjectSchema }) body: UpdateProjectDto,
  ): Promise<ProjectDto> {
    return this.projectsService.update(key, body);
  }

  /** Deletes the project with everything in it; its SDK keys stop working at once. */
  @Delete(':project')
  @HttpCode(204)
  remove(@ProjectKey() key: string): Promise<void> {
    return this.projectsService.remove(key);
  }
}
