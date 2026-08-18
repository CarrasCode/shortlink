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

## Full-stack browser E2E

The Playwright harness starts an isolated PostgreSQL Compose project, Spring Boot, and the Angular
development server. It removes its containers and volume when the run finishes. Docker, Docker
Compose, Java 21, and the pinned Node.js/npm runtime are required.

Install Chromium once, then run the suite from `frontend/`:

```bash
JAVA_HOME=/path/to/java-21 fnm exec --using v24.19.0 npm run e2e:install
JAVA_HOME=/path/to/java-21 fnm exec --using v24.19.0 npm run e2e
```

Each invocation owns a uniquely named Compose project by default. The harness uses ports `44200`,
`48080`, and `55432`; override them with `E2E_FRONTEND_PORT`, `E2E_BACKEND_PORT`, and
`E2E_POSTGRES_PORT` for overlapping runs. Set `E2E_COMPOSE_PROJECT_NAME` only when an explicit,
caller-owned project identity is required.

Frontend CI runs `npm ci`, the non-watch test suite, and the production build for frontend changes targeting `main`.
