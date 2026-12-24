import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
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
import { type Observable, catchError, throwError } from 'rxjs';
import type { FlagsApi } from './flags-api';

/**
 * The admin endpoints over HTTP. Failures become plain `Error`s carrying the API's
 * message, which the dialogs show as they are.
 */
@Injectable({ providedIn: 'root' })
export class HttpFlagsApi implements FlagsApi {
  private readonly http = inject(HttpClient);

  listProjects(): Observable<ProjectDto[]> {
    return this.http.get<ProjectDto[]>('/api/projects').pipe(catchError(toApiError));
  }

  getProject(project: string): Observable<ProjectDto> {
    return this.http.get<ProjectDto>(projectPath(project)).pipe(catchError(toApiError));
  }

  createProject(body: CreateProjectDto): Observable<ProjectDto> {
    return this.http.post<ProjectDto>('/api/projects', body).pipe(catchError(toApiError));
  }

  updateProject(project: string, body: UpdateProjectDto): Observable<ProjectDto> {
    return this.http.patch<ProjectDto>(projectPath(project), body).pipe(catchError(toApiError));
  }

  deleteProject(project: string): Observable<void> {
    return this.http.delete<void>(projectPath(project)).pipe(catchError(toApiError));
  }

  listEnvironments(project: string): Observable<EnvironmentDto[]> {
    return this.http
      .get<EnvironmentDto[]>(`${projectPath(project)}/environments`)
      .pipe(catchError(toApiError));
  }

  createEnvironment(project: string, body: CreateEnvironmentDto): Observable<EnvironmentDto> {
    return this.http
      .post<EnvironmentDto>(`${projectPath(project)}/environments`, body)
      .pipe(catchError(toApiError));
  }

  deleteEnvironment(project: string, key: string): Observable<void> {
    return this.http
      .delete<void>(`${projectPath(project)}/environments/${encodeURIComponent(key)}`)
      .pipe(catchError(toApiError));
  }

  listFlags(project: string): Observable<FlagDto[]> {
    return this.http.get<FlagDto[]>(`${projectPath(project)}/flags`).pipe(catchError(toApiError));
  }

  createFlag(project: string, body: CreateFlagDto): Observable<FlagDto> {
    return this.http
      .post<FlagDto>(`${projectPath(project)}/flags`, body)
      .pipe(catchError(toApiError));
  }

  updateFlag(project: string, key: string, body: UpdateFlagDto): Observable<FlagDto> {
    return this.http
      .patch<FlagDto>(`${projectPath(project)}/flags/${encodeURIComponent(key)}`, body)
      .pipe(catchError(toApiError));
  }

  removeFlag(project: string, key: string, environment: string): Observable<void> {
    return this.http
      .delete<void>(
        `${projectPath(project)}/flags/${encodeURIComponent(key)}/environments/${encodeURIComponent(environment)}`,
      )
      .pipe(catchError(toApiError));
  }

  listUserAttributes(project: string): Observable<UserAttributeDto[]> {
    return this.http
      .get<UserAttributeDto[]>(userAttributesPath(project))
      .pipe(catchError(toApiError));
  }

  createUserAttribute(project: string, body: CreateUserAttributeDto): Observable<UserAttributeDto> {
    return this.http
      .post<UserAttributeDto>(userAttributesPath(project), body)
      .pipe(catchError(toApiError));
  }

  updateUserAttribute(
    project: string,
    name: string,
    body: UpdateUserAttributeDto,
  ): Observable<UserAttributeDto> {
    return this.http
      .patch<UserAttributeDto>(`${userAttributesPath(project)}/${encodeURIComponent(name)}`, body)
      .pipe(catchError(toApiError));
  }

  deleteUserAttribute(project: string, name: string): Observable<void> {
    return this.http
      .delete<void>(`${userAttributesPath(project)}/${encodeURIComponent(name)}`)
      .pipe(catchError(toApiError));
  }

  listSdkKeys(project: string, environment: string): Observable<SdkKeyDto[]> {
    return this.http
      .get<SdkKeyDto[]>(sdkKeysPath(project, environment))
      .pipe(catchError(toApiError));
  }

  createSdkKey(project: string, environment: string, body: CreateSdkKeyDto): Observable<SdkKeyDto> {
    return this.http
      .post<SdkKeyDto>(sdkKeysPath(project, environment), body)
      .pipe(catchError(toApiError));
  }

  revokeSdkKey(project: string, environment: string, id: string): Observable<void> {
    return this.http
      .delete<void>(`${sdkKeysPath(project, environment)}/${encodeURIComponent(id)}`)
      .pipe(catchError(toApiError));
  }
}

/** The admin's endpoint for a project; everything else it holds is under it. */
function projectPath(project: string): string {
  return `/api/projects/${encodeURIComponent(project)}`;
}

/** The admin's endpoint for a project's user attributes. */
function userAttributesPath(project: string): string {
  return `${projectPath(project)}/user-attributes`;
}

/** The admin's endpoint for an environment's SDK keys. */
function sdkKeysPath(project: string, environment: string): string {
  return `${projectPath(project)}/environments/${encodeURIComponent(environment)}/sdk-keys`;
}

function toApiError(error: unknown): Observable<never> {
  return throwError(() => new Error(apiErrorMessage(error)));
}

const GATEWAY_ERRORS = new Set([502, 503, 504]);

/**
 * What went wrong, in the API's words. Nest answers `{ message }`, a string or, for a
 * body that fails validation, one string per problem.
 */
export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Something went wrong. Try again.';
  }
  if (error.status === 0) {
    return 'The API could not be reached. Check that it is running.';
  }
  // The dev server's proxy, or nginx in the images, answers for an API that is down.
  if (GATEWAY_ERRORS.has(error.status)) {
    return (
      `The API is not responding (${error.status}). Check that it is running and can ` +
      'reach its database.'
    );
  }
  const body: unknown = error.error;
  const message =
    typeof body === 'object' && body !== null && 'message' in body ? body.message : undefined;
  if (typeof message === 'string' && message) {
    return message;
  }
  if (Array.isArray(message) && message.length > 0) {
    return message.join(' · ');
  }
  return `The API answered ${error.status} ${error.statusText}.`.replace(' .', '.');
}
