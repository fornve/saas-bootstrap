import type { User } from 'firebase/auth';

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
      throw new Error(body?.error ?? `Nie udało się wykonać operacji (${response.status}).`);
    }
    return response.status === 204 ? undefined as T : await response.json();
  };
}
export type Api = ReturnType<typeof createApi>;
export function errorText(error: unknown) { return error instanceof Error ? error.message : 'Wystąpił nieznany błąd.'; }
