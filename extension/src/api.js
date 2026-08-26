import { normalizeHttpUrl } from './links.js';

export const API_ORIGIN = 'https://curtu.link';

// Future account authorization belongs here, not in context-menu handling.
export async function anonymousAuthorizationHeaders() {
  return {};
}

export class CreateLinkError extends Error {}

export async function createShortLink(destination, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const authorizationHeaders = options.authorizationHeaders ?? anonymousAuthorizationHeaders;
  let response;

  try {
    response = await fetchImpl(`${options.apiOrigin ?? API_ORIGIN}/api/v1/links`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        ...(await authorizationHeaders()),
      },
      body: JSON.stringify({ destination }),
    });
  } catch {
    throw new CreateLinkError('No se pudo conectar con curtu. Comprueba tu conexión e inténtalo de nuevo.');
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) throw new CreateLinkError(errorMessage(response.status, body?.code));
  if (typeof body?.code !== 'string' || !body.code.trim()) {
    throw new CreateLinkError('curtu devolvió una respuesta inesperada. Inténtalo de nuevo más tarde.');
  }

  const publicUrl = normalizeHttpUrl(body.publicUrl);
  if (!publicUrl) throw new CreateLinkError('curtu devolvió un enlace corto no válido. Inténtalo de nuevo más tarde.');
  return publicUrl;
}

function errorMessage(status, code) {
  if (status === 429 && code === 'LINK_CREATION_RATE_LIMITED') {
    return 'Se han acortado demasiados enlaces recientemente. Inténtalo de nuevo más tarde.';
  }
  if (code === 'INVALID_DESTINATION') return 'Esta URL no se puede acortar.';
  if (['LINK_STORAGE_UNAVAILABLE', 'LINK_CREATION_RATE_LIMIT_UNAVAILABLE'].includes(code)) {
    return 'curtu no está disponible temporalmente. Inténtalo de nuevo más tarde.';
  }
  return 'No se pudo acortar esta URL. Inténtalo de nuevo más tarde.';
}
