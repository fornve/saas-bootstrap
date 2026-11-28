import { apiErrors, type ApiErrorCode } from '../shared/api-errors.js';

export class HttpError extends Error {
  constructor(public status: number, public code: ApiErrorCode) { super(apiErrors[code].en); }
}

export function errorResponse(code: ApiErrorCode) { return { code, error: apiErrors[code].en }; }

export function requireAccess(allowed: unknown): asserts allowed {
  if (!allowed) throw new HttpError(403, 'forbidden');
}
