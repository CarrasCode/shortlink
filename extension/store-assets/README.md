# Chrome Web Store asset capture

Capture the exact packaged extension in a clean Chrome profile. Do not create screenshots from mocks or add simulated assets.

## Capture procedure

1. Run `npm test`, `npm run validate`, and `npm run package` from `extension/`.
2. Extract `dist/curtu-extension-<version>.zip` into a temporary directory.
3. Start a clean Chrome profile, open `chrome://extensions`, enable Developer mode, and load that extracted directory.
4. Confirm the name and version match `manifest.json` and the service worker has no errors.
5. Open `https://example.com` with no personal data, account state, tokens, private tabs, or identifying browser chrome visible.
6. Capture the privacy disclosure, context-menu action, and successful result from the real extension.
7. Export at a dimension accepted by the current Chrome Web Store panel; prefer 1280 by 800 when available.
8. Review at 100% scale for legibility, accurate Spanish copy, and absence of personal or misleading content.
9. Keep captures outside the extension upload archive.

Store requirements can change. Treat the developer dashboard shown at upload time as authoritative for dimensions and required asset counts.
