import assert from 'node:assert/strict';
import test from 'node:test';

import { createShortLink, CreateLinkError } from '../src/api.js';
import { destinationFromContext, normalizeHttpUrl } from '../src/links.js';

test('accepts absolute HTTP(S) URLs and rejects malformed or credentialed input', () => {
  assert.equal(normalizeHttpUrl(' https://example.com/a?q=1 '), 'https://example.com/a?q=1');
  for (const value of ['example.com', 'ftp://example.com', 'https://u:p@example.com', 'not a URL']) {
    assert.equal(normalizeHttpUrl(value), null);
  }
});

test('takes the destination from the matching context menu only', () => {
  assert.equal(destinationFromContext({ menuItemId: 'shorten-link', linkUrl: 'https://example.com' }), 'https://example.com');
  assert.equal(destinationFromContext({ menuItemId: 'shorten-selection', selectionText: ' https://example.org/x ' }), 'https://example.org/x');
  assert.equal(destinationFromContext({ menuItemId: 'shorten-selection', selectionText: 'hello' }), null);
});

test('posts the anonymous API contract without credentials and accepts publicUrl', async () => {
  let captured;
  const result = await createShortLink('https://example.com', {
    apiOrigin: 'https://short.test',
    authorizationHeaders: async () => ({ Authorization: 'Bearer future-token' }),
    fetchImpl: async (url, init) => {
      captured = { url, init };
      return new Response(JSON.stringify({ code: 'Ab12cd34', publicUrl: 'https://short.test/Ab12cd34' }), { status: 201 });
    },
  });
  assert.equal(result, 'https://short.test/Ab12cd34');
  assert.equal(captured.url, 'https://short.test/api/v1/links');
  assert.equal(captured.init.credentials, 'omit');
  assert.equal(captured.init.headers.Authorization, 'Bearer future-token');
  assert.deepEqual(JSON.parse(captured.init.body), { destination: 'https://example.com' });
});

test('maps problem, malformed response, and network failures to safe messages', async () => {
  const cases = [
    [async () => new Response(JSON.stringify({ code: 'LINK_CREATION_RATE_LIMITED' }), { status: 429 }), /demasiados enlaces/],
    [async () => new Response('{}', { status: 201 }), /respuesta inesperada/],
    [async () => { throw new Error('secret'); }, /No se pudo conectar/],
  ];
  for (const [fetchImpl, expected] of cases) {
    await assert.rejects(() => createShortLink('https://example.com', { fetchImpl }), (error) => {
      assert.ok(error instanceof CreateLinkError);
      return expected.test(error.message);
    });
  }
});
