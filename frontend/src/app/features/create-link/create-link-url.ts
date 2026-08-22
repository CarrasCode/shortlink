export function buildPublicUrl(
  code: string,
  origin: string = globalThis.location.origin,
): string | null {
  const value = code.trim();
  if (!value || /[\u0000-\u001f\u007f/\\]/u.test(value) || value === '.' || value === '..') {
    return null;
  }

  try {
    const normalizedOrigin = new URL(origin).origin;
    return `${normalizedOrigin}/${encodeURIComponent(value)}`;
  } catch {
    return null;
  }
}
