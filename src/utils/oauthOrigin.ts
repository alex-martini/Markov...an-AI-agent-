export function isExpectedOriginMatch(
  incomingOrigin: string,
  currentOrigin: string
): boolean {
  return Boolean(incomingOrigin && currentOrigin && incomingOrigin === currentOrigin);
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  if (typeof window === 'undefined') return false;
  return isExpectedOriginMatch(origin, window.location.origin);
}
