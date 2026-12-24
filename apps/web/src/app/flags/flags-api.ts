import { InjectionToken, inject } from '@angular/core';
import type {
  CreateEnvironmentDto,
  CreateFlagDto,
  CreateProjectDto,
  CreateSdkKeyDto,
  CreateUserAttributeDto,
  EnvironmentDto,
  FlagDto,
  ProjectDto,
  SdkKeyDto,
  UpdateFlagDto,
  UpdateProjectDto,
  UpdateUserAttributeDto,
  UserAttributeDto,
} from '@jdevel/switchyard-common';
import type { Observable } from 'rxjs';
import { HttpFlagsApi } from './http-flags-api';

/**
 * The admin endpoints of the API: projects, and each project's environments, flags, user
 * attributes and SDK keys. Components reach them through `ProjectsStore`, `FlagsStore`,
 * `UserAttributesStore` and `SdkKeysStore`.
 */
export interface FlagsApi {
  /** `GET /api/projects` */
  listProjects(): Observable<ProjectDto[]>;
  /** `GET /api/projects/:project` */
  getProject(project: string): Observable<ProjectDto>;
  /** `POST /api/projects` */
  createProject(body: CreateProjectDto): Observable<ProjectDto>;
  /** `PATCH /api/projects/:project` */
  updateProject(project: string, body: UpdateProjectDto): Observable<ProjectDto>;
  /** `DELETE /api/projects/:project` */
  deleteProject(project: string): Observable<void>;
  /** `GET /api/projects/:project/environments` */
  listEnvironments(project: string): Observable<EnvironmentDto[]>;
  /** `POST /api/projects/:project/environments` */
  createEnvironment(project: string, body: CreateEnvironmentDto): Observable<EnvironmentDto>;
  /** `DELETE /api/projects/:project/environments/:key` */
  deleteEnvironment(project: string, key: string): Observable<void>;
  /** `GET /api/projects/:project/flags` */
  listFlags(project: string): Observable<FlagDto[]>;
  /** `POST /api/projects/:project/flags` */
  createFlag(project: string, body: CreateFlagDto): Observable<FlagDto>;
  /** `PATCH /api/projects/:project/flags/:key` */
  updateFlag(project: string, key: string, body: UpdateFlagDto): Observable<FlagDto>;
  /** `DELETE /api/projects/:project/flags/:key/environments/:environment` */
  removeFlag(project: string, key: string, environment: string): Observable<void>;
  /** `GET /api/projects/:project/user-attributes` */
  listUserAttributes(project: string): Observable<UserAttributeDto[]>;
  /** `POST /api/projects/:project/user-attributes` */
  createUserAttribute(project: string, body: CreateUserAttributeDto): Observable<UserAttributeDto>;
  /** `PATCH /api/projects/:project/user-attributes/:name` */
  updateUserAttribute(
    project: string,
    name: string,
    body: UpdateUserAttributeDto,
  ): Observable<UserAttributeDto>;
  /** `DELETE /api/projects/:project/user-attributes/:name` */
  deleteUserAttribute(project: string, name: string): Observable<void>;
  /** `GET /api/projects/:project/environments/:environment/sdk-keys` */
  listSdkKeys(project: string, environment: string): Observable<SdkKeyDto[]>;
  /** `POST /api/projects/:project/environments/:environment/sdk-keys` */
  createSdkKey(project: string, environment: string, body: CreateSdkKeyDto): Observable<SdkKeyDto>;
  /** `DELETE /api/projects/:project/environments/:environment/sdk-keys/:id` */
  revokeSdkKey(project: string, environment: string, id: string): Observable<void>;
}

/**
 * The `FlagsApi` the admin talks to: the API over HTTP. Tests swap in the in-memory
 * `FakeFlagsApi` with `provideFakeFlagsApi()`.
 */
export const FLAGS_API = new InjectionToken<FlagsApi>('FlagsApi', {
  providedIn: 'root',
  factory: (): FlagsApi => inject(HttpFlagsApi),
});
