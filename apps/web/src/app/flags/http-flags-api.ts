import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CreateEnvironmentDto,
  CreateFlagDto,
  CreateSdkKeyDto,
  EnvironmentDto,
  FlagDto,
  SdkKeyDto,
  UpdateFlagDto,
} from '@switchyard/common';
import { type Observable, catchError, throwError } from 'rxjs';

/**
 * The flags, environments and SDK keys endpoints over HTTP. Failures become plain `Error`s
 * carrying the API's message, which the dialogs show as they are.
 */
@Injectable({ providedIn: 'root' })
export class HttpFlagsApi {
  private readonly http = inject(HttpClient);

  listEnvironments(): Observable<EnvironmentDto[]> {
    return this.http.get<EnvironmentDto[]>('/api/environments').pipe(catchError(toApiError));
  }

  createEnvironment(body: CreateEnvironmentDto): Observable<EnvironmentDto> {
    return this.http.post<EnvironmentDto>('/api/environments', body).pipe(catchError(toApiError));
  }

  deleteEnvironment(key: string): Observable<void> {
    return this.http
      .delete<void>(`/api/environments/${encodeURIComponent(key)}`)
      .pipe(catchError(toApiError));
  }

  listFlags(): Observable<FlagDto[]> {
    return this.http.get<FlagDto[]>('/api/flags').pipe(catchError(toApiError));
  }

  createFlag(body: CreateFlagDto): Observable<FlagDto> {
    return this.http.post<FlagDto>('/api/flags', body).pipe(catchError(toApiError));
  }

  updateFlag(key: string, body: UpdateFlagDto): Observable<FlagDto> {
    return this.http
      .patch<FlagDto>(`/api/flags/${encodeURIComponent(key)}`, body)
      .pipe(catchError(toApiError));
  }

  removeFlag(key: string, environment: string): Observable<void> {
    return this.http
      .delete<void>(
        `/api/flags/${encodeURIComponent(key)}/environments/${encodeURIComponent(environment)}`,
      )
      .pipe(catchError(toApiError));
  }

  listSdkKeys(environment: string): Observable<SdkKeyDto[]> {
    return this.http.get<SdkKeyDto[]>(sdkKeysPath(environment)).pipe(catchError(toApiError));
  }

  createSdkKey(environment: string, body: CreateSdkKeyDto): Observable<SdkKeyDto> {
    return this.http.post<SdkKeyDto>(sdkKeysPath(environment), body).pipe(catchError(toApiError));
  }

  revokeSdkKey(environment: string, id: string): Observable<void> {
    return this.http
      .delete<void>(`${sdkKeysPath(environment)}/${encodeURIComponent(id)}`)
      .pipe(catchError(toApiError));
  }
}

/** The admin's endpoint for an environment's SDK keys. */
function sdkKeysPath(environment: string): string {
  return `/api/environments/${encodeURIComponent(environment)}/sdk-keys`;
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
