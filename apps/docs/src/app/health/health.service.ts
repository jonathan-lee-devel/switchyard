import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { HealthResponseDto } from '@jdevel/switchyard-common';
import type { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  getHealth(): Observable<HealthResponseDto> {
    return this.http.get<HealthResponseDto>('/api/health');
  }
}
