/**
 * Normalizes raw API/network error strings into short, clean, user-facing messages.
 */
export function formatCleanError(
  err: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  const raw =
    typeof err === 'string'
      ? err.trim()
      : err instanceof Error
        ? err.message.trim()
        : '';

  if (!raw) return fallback;

  const lower = raw.toLowerCase();

  if (
    lower.includes('returned html') ||
    lower.includes('unexpected token') ||
    lower.includes('json')
  ) {
    return 'Service temporarily unavailable. Please retry.';
  }

  if (
    lower === 'failed to fetch' ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('load failed') ||
    lower.includes('aborted')
  ) {
    return 'Connection failed. Check your network and retry.';
  }

  if (lower.includes('unable to load real market data')) {
    return 'Market feed temporarily unavailable. Please retry.';
  }

  if (lower.includes('unable to fetch verified markets')) {
    return 'Market list unavailable. Please retry.';
  }

  if (lower.includes('too many authentication attempts')) {
    return 'Too many attempts. Wait a few minutes.';
  }

  if (lower.includes('authentication required')) {
    return 'Sign in required to continue.';
  }

  if (lower.includes('unable to complete 15m pool health scan')) {
    return '15M scan unavailable right now. Please retry.';
  }

  if (lower.includes('rate-limited') || lower.includes('rate limited')) {
    return 'Exchange feed busy. Please retry shortly.';
  }

  const sanitized = raw.replace(/\bbinance(\s+vision)?\b/gi, 'EthicX Analysis');

  if (sanitized.length > 110) {
    return `${sanitized.slice(0, 107).trimEnd()}...`;
  }

  return sanitized;
}
