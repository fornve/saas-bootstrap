import type { User } from 'firebase/auth';
import { apiErrors, isApiErrorCode } from '../shared/api-errors.js';
import type { Locale } from './locale.js';
import { messages } from './messages.js';

class ApiError extends Error {
  constructor(public status: number, public code: unknown) { super(`API request failed (${status})`); }
}

export function createApi(user: User) {
  return async function api<T = void>(path: string, method = 'GET', data?: object): Promise<T> {
    const response = await fetch(`/api${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new ApiError(response.status, body?.code);
    }
    return response.status === 204 ? undefined as T : await response.json();
  };
}
export type Api = ReturnType<typeof createApi>;
export function errorText(error: unknown, locale: Locale) {
  if (!(error instanceof ApiError)) return messages[locale].connectionFailed;
  return isApiErrorCode(error.code) ? apiErrors[error.code][locale] : messages[locale].requestFailed(error.status);
}
