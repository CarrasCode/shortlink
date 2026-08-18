# ShortLink Frontend

Standalone Angular application using routing, SCSS, npm, and Vitest.

## Local commands

Use Node.js 24.19.0, pinned in `.node-version`, and run these commands from `frontend/`:

```bash
npm ci
npm start
npm test
npm run build
```

Development serves the application at `http://localhost:4200/`. Build output is written to `dist/`.

Frontend CI runs `npm ci`, the non-watch test suite, and the production build for frontend changes targeting `main`.
