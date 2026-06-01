/**
 * fetch with one automatic retry for transient failures (5xx, network errors).
 * Skips retry on auth/client errors (4xx) since those will not fix themselves.
 *
 * Extracted from the TMI production codebase (src/lib/fetch-retry.ts).
 */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  delayMs = 800
): Promise<Response> {
  try {
    const res = await fetch(input, init);
    if (res.ok || (res.status >= 400 && res.status < 500)) return res;
  } catch {
    // network error — fall through to retry
  }
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return fetch(input, init);
}
