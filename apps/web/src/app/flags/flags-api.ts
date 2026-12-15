import { InjectionToken, inject } from '@angular/core';
import type {
  CreateEnvironmentDto,
  CreateFlagDto,
  EnvironmentDto,
  FlagDto,
  UpdateFlagDto,
} from '@switchyard/common';
import type { Observable } from 'rxjs';
import { HttpFlagsApi } from './http-flags-api';

/** The flags and environments endpoints of the API. Components reach them through `FlagsStore`. */
export interface FlagsApi {
  /** `GET /api/environments` */
  listEnvironments(): Observable<EnvironmentDto[]>;
  /** `POST /api/environments` */
  createEnvironment(body: CreateEnvironmentDto): Observable<EnvironmentDto>;
  /** `DELETE /api/environments/:key` */
  deleteEnvironment(key: string): Observable<void>;
  /** `GET /api/flags` */
  listFlags(): Observable<FlagDto[]>;
  /** `POST /api/flags` */
  createFlag(body: CreateFlagDto): Observable<FlagDto>;
  /** `PATCH /api/flags/:key` */
  updateFlag(key: string, body: UpdateFlagDto): Observable<FlagDto>;
}

/**
 * The `FlagsApi` the admin talks to: the API over HTTP. Tests swap in the in-memory
 * `FakeFlagsApi` with `provideFakeFlagsApi()`.
 */
export const FLAGS_API = new InjectionToken<FlagsApi>('FlagsApi', {
  providedIn: 'root',
  factory: (): FlagsApi => inject(HttpFlagsApi),
});
