export function registerClipboard(chromeApi, documentApi) {
  chromeApi.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.target !== 'offscreen' || message.type !== 'copy') return false;
    const textarea = documentApi.querySelector('textarea');
    textarea.value = message.text;
    textarea.select();
    sendResponse({ ok: documentApi.execCommand('copy') });
    return false;
  });
}

if (typeof chrome !== 'undefined') registerClipboard(chrome, document);
