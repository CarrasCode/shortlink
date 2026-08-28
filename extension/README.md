# Load and test the curtu extension

This unpacked Manifest V3 extension shortens link targets and selected absolute HTTP(S) URLs through the anonymous production API, then copies the returned short URL.

## Automated checks

From `extension/` run:

```bash
npm test
npm run validate
npm run package
```

No dependency installation is required. Packaging writes the deterministic upload archive to `dist/` with `manifest.json` at the archive root.

## Load unpacked

1. Open `chrome://extensions` in Chrome, `edge://extensions` in Edge, or `brave://extensions` in Brave.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this `extension/` directory.
4. Confirm **curtu: acortador de enlaces** appears without manifest or service-worker errors.
5. Select the extension icon and confirm the privacy disclosure opens without sending a network request.

The package allows API traffic only to `https://curtu.link/*`. It requests context-menu, notification, offscreen-document, and clipboard-write access. It does not request cookies and sends API requests with credentials omitted.

## Manual scenarios

1. Select the curtu icon. Confirm the disclosure explains that the full URL is sent to curtu and Google Web Risk only after a context-menu choice, links to the HTTPS privacy policy, and creates no request in the popup or service worker Network panels.
2. Right-click a normal web hyperlink and choose **Acortar enlace con curtu**. Confirm the notification says **Enlace acortado y copiado**, then paste it and verify the value is the returned `https://curtu.link/...` URL.
3. Select a complete `https://example.com/path` string, right-click it, and choose **Acortar URL seleccionada con curtu**. Confirm the same copy result.
4. Select `example.com` or ordinary text and use the selection command. Confirm an invalid-selection notification appears and no request is shown in the extension service worker's Network panel.
5. Right-click a non-HTTP link such as `mailto:test@example.com`. Confirm the extension rejects it before calling the API.
6. Disable the network and repeat a valid action. Confirm a connection failure notification appears.
7. Block clipboard access for the extension, if the browser exposes that control, and confirm it reports that creation succeeded but copying failed.
8. Reload the extension twice and restart the browser. Confirm each context has exactly one curtu menu item.

Inspect runtime errors from the extension card's **Service worker** link. Authenticated owned-link creation is outside this MVP. See `store-listing.es.md` for the store copy and disclosure checklist, and `store-assets/README.md` for evidence-based asset capture.
