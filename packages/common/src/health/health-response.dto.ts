/** Overall liveness state reported by the API's health endpoint. */
export const HealthStatus = {
  Ok: 'ok',
  Degraded: 'degraded',
  Down: 'down',
} as const;

export type HealthStatus = (typeof HealthStatus)[keyof typeof HealthStatus];

/** Response body of `GET /api/health`. */
export interface HealthResponseDto {
  status: HealthStatus;
  service: string;
  /** ISO-8601 timestamp of when the response was produced. */
  timestamp: string;
  uptimeSeconds: number;
}
