import express from 'express';
import { API_PREFIX, type HealthResponse } from '@chicken-farm/shared';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.get(`${API_PREFIX}/health`, (_req, res) => {
    const body: HealthResponse = { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
    res.json(body);
  });

  return app;
}
