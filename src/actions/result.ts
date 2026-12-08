export type ActionResult<T = null> =
  | { ok: true; data: T; warnings?: string[] }
  | { ok: false; error: string };

export function ok<T>(data: T, warnings?: string[]): ActionResult<T> {
  return warnings?.length ? { ok: true, data, warnings } : { ok: true, data };
}

export function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof Error) return { ok: false, error: error.message };
  return { ok: false, error: typeof error === "string" ? error : "Une erreur est survenue." };
}
