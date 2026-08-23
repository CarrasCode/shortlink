import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { expect, test } from '@playwright/test';

const emailLog = process.env['E2E_EMAIL_LOG_FILE'];
const frontendUrl = `http://127.0.0.1:${process.env['E2E_FRONTEND_PORT'] ?? '44200'}`;
const backendUrl = `http://127.0.0.1:${process.env['E2E_BACKEND_PORT'] ?? '48080'}`;
const password = 'owner-management-12';

test('manages owned links through the verified owner journey', async ({
  page,
  browser,
  request,
}) => {
  test.skip(!emailLog, 'run through e2e/run.sh so the isolated email log is configured');
  const email = `owner-${Date.now()}@example.com`;
  await registerVerifyLogin(page, email);
  await page.goto('/dashboard');
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  expect(await (await page.request.get(`${backendUrl}/api/v1/me`)).json()).toEqual({
    email,
    emailVerified: true,
  });

  const active = await createLink(page, 'active-owner', 'My-Story');
  const expired = await createLink(page, 'expired-owner');
  const redirect = await request.get(`${backendUrl}/${active.code}`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  await expect
    .poll(async () => {
      const response = await page.request.get(
        `${backendUrl}/api/v1/me/links/${active.code}/analytics`,
      );
      return response.ok() ? (await response.json()).lifetimeTotal : -1;
    })
    .toBeGreaterThan(0);
  expire(expired.code);

  await page.goto('/dashboard');
  await expect(page.getByText('ACTIVO', { exact: true })).toBeVisible();
  await expect(page.getByText('My-Story', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: `${frontendUrl}/r/My-Story` })).toBeVisible();
  await page.getByRole('button', { name: 'Ver analíticas' }).click();
  await expect(page.getByRole('heading', { name: 'Actividad observada' })).toBeVisible();
  await expect(page.getByText('Redirecciones activas observadas')).toBeVisible();
  await expect(page.getByText('Sin automatización identificada')).toBeVisible();
  await expect(page.getByText(/no visitas al destino/)).toBeVisible();
  expect(
    (await page.context().cookies()).filter(
      ({ name }) => name.startsWith('analytics') || name.startsWith('_ga'),
    ),
  ).toHaveLength(0);
  await page.route(
    `${frontendUrl}/api/v1/me/links/${active.code}/analytics`,
    (route) => route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{}' }),
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Ver analíticas' }).click();
  await expect(page.getByRole('alert')).toContainText('Las analíticas no están disponibles temporalmente');
  await page.getByLabel('Mostrar enlaces').selectOption('expired');
  await expect(page.getByText('EXPIRADO', { exact: true })).toBeVisible();
  await expect(page.getByText(active.code)).toHaveCount(0);
  await page.getByLabel('Mostrar enlaces').selectOption('all');
  await expect(page.getByText('EXPIRADO', { exact: true })).toBeVisible();

  const csrf = await page.request.delete(`${backendUrl}/api/v1/me/links/${active.code}`);
  expect(csrf.status()).toBe(403);
  const activeRow = page.locator('li').filter({ hasText: active.code });
  await activeRow.getByRole('button', { name: 'Eliminar', exact: true }).focus();
  await activeRow.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(page.locator('#delete-confirm')).toBeFocused();
  await page.getByRole('button', { name: 'Eliminar enlace', exact: true }).click();
  await expect(page.locator('p.live')).toContainText('Enlace eliminado.');
  await expect(page.locator('#dashboard-title')).toBeFocused();
  expect((await request.get(`${backendUrl}/r/my-story`, { maxRedirects: 0 })).status()).toBe(404);

  await expect(page.getByText('ELIMINADO', { exact: true })).toBeVisible();
  await page.locator('button[data-action="restore"]').click();
  await expect(page.locator('p.live')).toContainText('Enlace restaurado.');
  await expect(page.locator('#dashboard-title')).toBeFocused();
  await activeRow.getByRole('button', { name: 'Ver analíticas', exact: true }).click();
  await expect(page.getByText('Redirecciones activas observadas')).toBeVisible();
  const restored = await request.get(`${backendUrl}/r/MY-STORY`, { maxRedirects: 0 });
  expect(restored.status()).toBe(302);
  expect(restored.headers()['location']).toBe(`https://example.com/active-owner`);

  const other = await browser.newPage();
  const otherEmail = `other-${Date.now()}@example.com`;
  await registerVerifyLogin(other, otherEmail);
  await other.goto('/dashboard');
  await expect(other.getByText(otherEmail, { exact: true })).toBeVisible();
  await expect(other.getByText(active.code)).toHaveCount(0);
  expect(
    (await other.request.get(`${backendUrl}/api/v1/me/links/${active.code}/analytics`)).status(),
  ).toBe(404);
  expect((await other.request.get(`${backendUrl}/api/v1/me/links?filter=all`)).status()).toBe(200);
  expect(
    await (await other.request.get(`${backendUrl}/api/v1/me/links?filter=all`)).text(),
  ).not.toContain(active.code);
  await other.close();

  expect(
    await page.evaluate(() =>
      JSON.stringify({
        local: Object.entries(localStorage),
        session: Object.entries(sessionStorage),
      }),
    ),
  ).not.toMatch(/token|jwt|password|secret/i);
  await page.context().clearCookies();
  await page.route(`${frontendUrl}/api/v1/me`, (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ code: 'AUTHENTICATION_FAILED' }),
    }),
  );
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/app\/login$/);
});

async function registerVerifyLogin(
  page: import('@playwright/test').Page,
  email: string,
): Promise<void> {
  await page.goto('/app/register');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByLabel('Confirmar contraseña').fill(password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/app\/check-email$/);
  await page.goto('/app/verify');
  await page.getByLabel('Código de verificación').fill(await waitForToken(email));
  await page.getByRole('button', { name: 'Verificar cuenta' }).click();
  await expect(page).toHaveURL(/\/app\/login$/);
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/$/);
}

async function createLink(
  page: import('@playwright/test').Page,
  suffix: string,
  alias?: string,
): Promise<{ code: string }> {
  await page.goto('/');
  await page.getByLabel('URL de destino').fill(`https://example.com/${suffix}`);
  if (alias) await page.getByLabel('Alias personalizado').fill(alias);
  const response = page.waitForResponse(
    (response) =>
      response.url() === `${frontendUrl}/api/v1/links` && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Acortar', exact: true }).click();
  const body = (await (await response).json()) as {
    code: string;
    publicUrl: string;
    alias: string | null;
  };
  const link = page.getByRole('link', { name: body.publicUrl });
  await expect(link).toBeVisible();
  const code = body.code;
  expect(code).toMatch(/^[A-Za-z0-9]{8}$/);
  expect(body.alias).toBe(alias ?? null);
  return { code };
}

function expire(code: string): void {
  const composeFile = path.resolve(process.cwd(), '../docker-compose.yml');
  const sql = `UPDATE short_links SET created_at = now() - interval '2 minutes', expires_at = now() - interval '1 minute' WHERE code = '${code}'`;
  execFileSync(
    'docker',
    [
      'compose',
      '--project-name',
      process.env['E2E_COMPOSE_PROJECT_NAME'] ?? 'shortlink-e2e',
      '--file',
      composeFile,
      'exec',
      '-T',
      'postgres',
      'psql',
      '--username',
      process.env['POSTGRES_USER'] ?? 'shortlink_e2e',
      '--dbname',
      process.env['POSTGRES_DB'] ?? 'shortlink_e2e',
      `--command=${sql}`,
    ],
    { stdio: 'ignore' },
  );
}

async function waitForToken(email: string): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const log = await fs.readFile(emailLog!, 'utf8');
    const line = log
      .split('\n')
      .find((entry) => entry.includes(email) && entry.includes('Verification email queued'));
    const token = line?.match(/token=([^\s]+)/)?.[1];
    if (token) return token;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for verification email for ${email}`);
}
