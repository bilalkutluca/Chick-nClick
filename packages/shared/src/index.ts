// Types shared by apps/web and apps/api. SaveGame and the auth/save DTOs are added in Sprint 3.

export const API_PREFIX = '/api';

export interface HealthResponse {
  status: 'ok';
  uptimeSeconds: number;
}
