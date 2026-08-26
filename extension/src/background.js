import { createShortLink } from './api.js';
import { destinationFromContext } from './links.js';

const OFFSCREEN_PATH = 'offscreen.html';
const ICON = 'icons/icon-128.png';
export function registerBackground(chromeApi, createLink = createShortLink) {
  let operation = Promise.resolve();

  function installMenus() {
    chromeApi.contextMenus.removeAll(() => {
      chromeApi.contextMenus.create({
      id: 'shorten-link',
      title: 'Acortar enlace con curtu',
      contexts: ['link'],
    });
      chromeApi.contextMenus.create({
      id: 'shorten-selection',
      title: 'Acortar URL seleccionada con curtu',
      contexts: ['selection'],
    });
    });
  }

  chromeApi.runtime.onInstalled.addListener(installMenus);
  chromeApi.runtime.onStartup.addListener(installMenus);
  chromeApi.contextMenus.onClicked.addListener((info) => {
    operation = operation.then(() => shortenAndCopy(info)).catch(async (error) => {
      await notify('No se pudo completar la operación', error instanceof Error ? error.message : 'Error inesperado.');
    });
  });

  async function shortenAndCopy(info) {
    const destination = destinationFromContext(info);
    if (!destination) {
      const message = info.menuItemId === 'shorten-selection'
        ? 'Selecciona una URL HTTP(S) completa e inténtalo de nuevo.'
        : 'Solo se pueden acortar enlaces HTTP(S).';
      throw new Error(message);
    }

    const publicUrl = await createLink(destination);
    await copyToClipboard(publicUrl);
    await notify('Enlace recortado y copiado', publicUrl);
  }

  async function copyToClipboard(text) {
    try {
      const offscreenUrl = chromeApi.runtime.getURL(OFFSCREEN_PATH);
      const contexts = await chromeApi.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [offscreenUrl],
      });
      if (contexts.length === 0) {
        await chromeApi.offscreen.createDocument({
          url: OFFSCREEN_PATH,
          reasons: ['CLIPBOARD'],
          justification: 'Copiar el enlace corto creado desde el menú contextual.',
        });
      }

      const result = await chromeApi.runtime.sendMessage({ target: 'offscreen', type: 'copy', text });
      if (!result?.ok) throw new Error('El enlace se creó, pero no se pudo copiar.');
    } catch {
      throw new Error('El enlace se creó, pero no se pudo copiar.');
    } finally {
      await chromeApi.offscreen.closeDocument().catch(() => {});
    }
  }

  async function notify(title, message) {
    try {
      await chromeApi.notifications.create('shortlink-result', {
        type: 'basic', iconUrl: chromeApi.runtime.getURL(ICON), title, message,
      });
    } catch {
      const feedback = encodeURIComponent(`${title}\n\n${message}`);
      await chromeApi.tabs.create({ url: `data:text/plain;charset=utf-8,${feedback}` });
    }
  }

  return { idle: () => operation };
}

if (typeof chrome !== 'undefined') registerBackground(chrome);
