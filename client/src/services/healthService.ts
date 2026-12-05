import { api, type ApiSuccess } from './api';

export interface HealthStatus {
  status: 'ok';
  service: string;
  timestamp: string;
  database: 'connected' | 'unavailable' | 'not_configured';
  gemini: 'configured' | 'not_configured';
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await api.get<ApiSuccess<HealthStatus>>('/health');
  return res.data.data;
}
