/** Parse untrusted JSON without throwing; callers still validate the result shape. */
export function parseJsonOr<T>(text: string, fallback: T): unknown | T {
  try { return JSON.parse(text) as unknown; } catch { return fallback; }
}
