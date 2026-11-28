export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function requireAccess(allowed: unknown): asserts allowed {
  if (!allowed) throw new HttpError(403, 'Nie masz uprawnień do tej operacji.');
}
