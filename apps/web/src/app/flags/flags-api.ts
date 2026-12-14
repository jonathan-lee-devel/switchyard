import { InjectionToken, inject } from '@angular/core';
import type { CreateFlagDto, EnvironmentDto, FlagDto, UpdateFlagDto } from '@switchyard/common';
import type { Observable } from 'rxjs';
import { FakeFlagsApi } from './fake-flags-api';

/** The flags and environments endpoints of the API. Components reach them through `FlagsStore`. */
export interface FlagsApi {
  /** `GET /api/environments` */
  listEnvironments(): Observable<EnvironmentDto[]>;
  /** `GET /api/flags` */
  listFlags(): Observable<FlagDto[]>;
  /** `POST /api/flags` */
  createFlag(body: CreateFlagDto): Observable<FlagDto>;
  /** `PATCH /api/flags/:key` */
  updateFlag(key: string, body: UpdateFlagDto): Observable<FlagDto>;
}

/**
 * The `FlagsApi` the admin talks to. Until the API serves flags, `FakeFlagsApi` answers
 * from memory: point this factory at an `HttpClient` implementation to go live.
 */
export const FLAGS_API = new InjectionToken<FlagsApi>('FlagsApi', {
  providedIn: 'root',
  factory: (): FlagsApi => inject(FakeFlagsApi),
});
