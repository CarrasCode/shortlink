export function normalizeHttpUrl(value) {
  if (typeof value !== 'string') return null;
  const candidate = value.trim();
  if (!candidate || new TextEncoder().encode(candidate).length > 2048) return null;

  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) return null;
    if (parsed.username || parsed.password) return null;
    return candidate;
  } catch {
    return null;
  }
}

export function destinationFromContext(info) {
  if (info.menuItemId === 'shorten-link') return normalizeHttpUrl(info.linkUrl);
  if (info.menuItemId === 'shorten-selection') return normalizeHttpUrl(info.selectionText);
  return null;
}
