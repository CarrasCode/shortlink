import assert from 'node:assert/strict';
import test from 'node:test';

import { registerBackground } from '../src/background.js';
import { registerClipboard } from '../offscreen.js';

function mockChromium(copyResult = { ok: true }, notificationError) {
  const listeners = {};
  const menus = new Map();
  const calls = { removed: 0, documents: 0, closed: 0, messages: [], notifications: [], tabs: [] };
  const event = (name) => ({ addListener: (listener) => { listeners[name] = listener; } });
  const chromeApi = {
    contextMenus: {
      removeAll(callback) { calls.removed++; menus.clear(); callback(); },
      create(menu) { menus.set(menu.id, menu); },
      onClicked: event('click'),
    },
    runtime: {
      onInstalled: event('installed'),
      onStartup: event('startup'),
      getURL: (path) => `chrome-extension://id/${path}`,
      getContexts: async () => [],
      sendMessage: async (message) => { calls.messages.push(message); return copyResult; },
    },
    offscreen: {
      createDocument: async () => { calls.documents++; },
      closeDocument: async () => { calls.closed++; },
    },
    notifications: { create: async (_id, value) => { calls.notifications.push(value); if (notificationError) throw notificationError; } },
    tabs: { create: async (value) => calls.tabs.push(value) },
  };
  return { chromeApi, calls, listeners, menus };
}

test('installation and startup replace context menus without duplicates', () => {
  const mock = mockChromium();
  registerBackground(mock.chromeApi, async () => 'https://curtu.link/Ab12cd34');
  mock.listeners.installed();
  mock.listeners.startup();
  assert.equal(mock.calls.removed, 2);
  assert.deepEqual([...mock.menus.keys()], ['shorten-link', 'shorten-selection']);
  assert.deepEqual([...mock.menus.values()].map(({ title }) => title), ['Acortar enlace con curtu', 'Acortar URL seleccionada con curtu']);
});

test('click routing serializes work, copies through offscreen, and notifies success', async () => {
  const mock = mockChromium();
  const destinations = [];
  let release;
  const first = new Promise((resolve) => { release = resolve; });
  const worker = registerBackground(mock.chromeApi, async (destination) => {
    destinations.push(destination);
    if (destinations.length === 1) await first;
    return `https://curtu.link/${destinations.length}`;
  });
  mock.listeners.click({ menuItemId: 'shorten-link', linkUrl: 'https://example.com/one' });
  mock.listeners.click({ menuItemId: 'shorten-selection', selectionText: 'https://example.com/two' });
  await Promise.resolve();
  assert.deepEqual(destinations, ['https://example.com/one']);
  release();
  await worker.idle();
  assert.deepEqual(destinations, ['https://example.com/one', 'https://example.com/two']);
  assert.deepEqual(mock.calls.messages.map(({ text }) => text), ['https://curtu.link/1', 'https://curtu.link/2']);
  assert.equal(mock.calls.documents, 2);
  assert.equal(mock.calls.closed, 2);
  assert.deepEqual(mock.calls.notifications.map(({ title }) => title), ['Enlace recortado y copiado', 'Enlace recortado y copiado']);
  assert.ok(mock.calls.notifications.every(({ iconUrl }) => iconUrl === 'chrome-extension://id/icons/icon-128.png'));
});

test('invalid selection and clipboard failure produce errors and still clean up', async () => {
  const invalid = mockChromium();
  const invalidWorker = registerBackground(invalid.chromeApi, async () => assert.fail('API called'));
  invalid.listeners.click({ menuItemId: 'shorten-selection', selectionText: 'not a URL' });
  await invalidWorker.idle();
  assert.match(invalid.calls.notifications[0].message, /URL HTTP\(S\) completa/);

  const failedCopy = mockChromium({ ok: false }, new Error('Unable to download all specified images.'));
  const worker = registerBackground(failedCopy.chromeApi, async () => 'https://curtu.link/Ab12cd34');
  failedCopy.listeners.click({ menuItemId: 'shorten-link', linkUrl: 'https://example.com' });
  await worker.idle();
  assert.equal(failedCopy.calls.closed, 1);
  assert.match(failedCopy.calls.notifications[0].message, /no se pudo copiar/);
  assert.match(decodeURIComponent(failedCopy.calls.tabs[0].url), /No se pudo completar la operación.*no se pudo copiar/s);
});

test('offscreen clipboard listener selects text and reports the copy command result', () => {
  let listener;
  const chromeApi = { runtime: { onMessage: { addListener: (value) => { listener = value; } } } };
  for (const expected of [true, false]) {
    const textarea = { select() { this.selected = true; } };
    const documentApi = { querySelector: () => textarea, execCommand: (command) => command === 'copy' && expected };
    registerClipboard(chromeApi, documentApi);
    let response;
    assert.equal(listener({ target: 'offscreen', type: 'copy', text: 'short' }, {}, (value) => { response = value; }), false);
    assert.deepEqual({ value: textarea.value, selected: textarea.selected, response }, { value: 'short', selected: true, response: { ok: expected } });
  }
});
