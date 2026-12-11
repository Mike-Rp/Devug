/** Preserve an existing Error message; use the caller's established fallback otherwise. */
export function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}
