import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { expect, test } from '@playwright/test';

const backendUrl = `http://127.0.0.1:${process.env['E2E_BACKEND_PORT'] ?? '48080'}`;
const frontendUrl = `http://127.0.0.1:${process.env['E2E_FRONTEND_PORT'] ?? '44200'}`;

test('creates, persists, and redirects an anonymous short link', async ({ page, request }) => {
  const destination = `https://example.com/articles/playwright-${Date.now()}?source=e2e`;

  await page.goto('/');
  let creationBody:
    { code: string; expiresAt: string; alias: string | null; publicUrl: string } | undefined;
  let creationStatus = 0;
  let captureResponse!: () => void;
  const responseCaptured = new Promise<void>((resolve) => {
    captureResponse = resolve;
  });
  await page.route(`${frontendUrl}/api/v1/links`, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    creationStatus = response.status();
    creationBody = (await response.json()) as {
      code: string;
      expiresAt: string;
      alias: string | null;
      publicUrl: string;
    };
    await route.fulfill({ response });
    captureResponse();
  });
  const creationRequest = page.waitForRequest(
    (request) => request.url() === `${frontendUrl}/api/v1/links` && request.method() === 'POST',
  );
  await page.getByLabel('URL de destino').fill(destination);
  await page.getByRole('button', { name: 'Acortar', exact: true }).click();

  await responseCaptured;
  expect(creationStatus).toBe(201);
  expect((await creationRequest).postDataJSON()).toEqual({ destination });
  const body = creationBody!;
  expect(body).toBeDefined();
  expect(body.code).toMatch(/^[A-Za-z0-9]{8}$/);
  expect(Number.isNaN(Date.parse(body.expiresAt))).toBe(false);
  expect(body.alias).toBeNull();

  const publicUrl = body.publicUrl;
  expect(publicUrl).toBe(`${frontendUrl}/${body.code}`);
  await expect(page.getByRole('link', { name: publicUrl })).toHaveAttribute('href', publicUrl);
  expect(readPersistedDestination(body.code)).toBe(destination);

  const redirect = await request.get(`${backendUrl}/${body.code}`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  expect(redirect.headers()['location']).toBe(destination);
});

test('shows the backend validation contract for an unsafe destination', async ({ page }) => {
  const destination = 'https://localhost/private';

  await page.goto('/');
  let validationStatus = 0;
  let validationBody: { code?: string } | undefined;
  let captureResponse!: () => void;
  const responseCaptured = new Promise<void>((resolve) => {
    captureResponse = resolve;
  });
  await page.route(`${frontendUrl}/api/v1/links`, async (route) => {
    const response = await route.fetch();
    validationStatus = response.status();
    validationBody = (await response.json()) as { code?: string };
    await route.fulfill({ response });
    captureResponse();
  });
  await page.getByLabel('URL de destino').fill(destination);
  await page.getByRole('button', { name: 'Acortar', exact: true }).click();

  await responseCaptured;
  expect(validationStatus).toBe(400);
  expect(validationBody).toMatchObject({ code: 'INVALID_DESTINATION' });
  await expect(page.getByRole('alert')).toHaveText('La URL de destino no es válida.');
});

test('hides malformed alias paths behind LINK_NOT_FOUND', async ({ request }) => {
  for (const path of ['/r/not/one-segment', '/r/a%2Fb', '/r/a%5Cb']) {
    const response = await request.get(`${backendUrl}${path}`, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
    expect(await response.json(), path).toMatchObject({ code: 'LINK_NOT_FOUND' });
  }

  // A decoded NUL is rejected by Tomcat before application routing.
  expect((await request.get(`${backendUrl}/r/a%00b`, { maxRedirects: 0 })).status()).toBe(400);
});

function readPersistedDestination(code: string): string {
  expect(code).toMatch(/^[A-Za-z0-9]{8}$/);
  const composeFile = path.resolve(process.cwd(), '../docker-compose.yml');
  const project = process.env['E2E_COMPOSE_PROJECT_NAME'] ?? 'shortlink-e2e';
  const user = process.env['POSTGRES_USER'] ?? 'shortlink_e2e';
  const database = process.env['POSTGRES_DB'] ?? 'shortlink_e2e';
  return execFileSync(
    'docker',
    [
      'compose',
      '--project-name',
      project,
      '--file',
      composeFile,
      'exec',
      '-T',
      'postgres',
      'psql',
      '--username',
      user,
      '--dbname',
      database,
      '--tuples-only',
      '--no-align',
      '--command',
      `SELECT destination FROM short_links WHERE code = '${code}'`,
    ],
    { encoding: 'utf8' },
  ).trim();
}
