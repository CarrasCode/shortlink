# Load and test the curtu extension

This unpacked Manifest V3 extension shortens link targets and selected absolute HTTP(S) URLs through the anonymous production API, then copies the returned short URL.

## Automated checks

From `extension/` run:

```bash
npm test
npm run validate
```

No dependency installation or build step is required.

## Load unpacked

1. Open `chrome://extensions` in Chrome, `edge://extensions` in Edge, or `brave://extensions` in Brave.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this `extension/` directory.
4. Confirm **curtu - Acortador de enlaces** appears without manifest or service-worker errors.

The package allows API traffic only to `https://curtu.link/*`. It requests context-menu, notification, offscreen-document, and clipboard-write access. It does not request cookies and sends API requests with credentials omitted.

## Manual scenarios

1. Right-click a normal web hyperlink and choose **Acortar enlace con curtu**. Confirm the notification says **Enlace recortado y copiado**, then paste it and verify the value is the returned `https://curtu.link/...` URL.
2. Select a complete `https://example.com/path` string, right-click it, and choose **Acortar URL seleccionada con curtu**. Confirm the same copy result.
3. Select `example.com` or ordinary text and use the selection command. Confirm an invalid-selection notification appears and no request is shown in the extension service worker's Network panel.
4. Right-click a non-HTTP link such as `mailto:test@example.com`. Confirm the extension rejects it before calling the API.
5. Disable the network and repeat a valid action. Confirm a connection failure notification appears.
6. Block clipboard access for the extension, if the browser exposes that control, and confirm it reports that creation succeeded but copying failed.
7. Reload the extension twice and restart the browser. Confirm each context has exactly one curtu menu item.

Inspect runtime errors from the extension card's **Service worker** link. Browser/store packaging and authenticated owned-link creation are outside this MVP.
