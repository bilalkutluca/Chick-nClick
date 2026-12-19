// The error body of every API route (docs/api.md, Errors).
import type { Response } from 'express';
import type { ApiError, ApiErrorCode } from '@chicken-farm/shared';

export function sendError(res: Response, status: number, code: ApiErrorCode, message: string) {
  const body: ApiError = { error: { code, message } };
  res.status(status).json(body);
}
