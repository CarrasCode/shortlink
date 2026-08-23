import fs from 'node:fs/promises';

import { expect, test } from '@playwright/test';

const emailLog = process.env['E2E_EMAIL_LOG_FILE'];
const backendUrl = `http://127.0.0.1:${process.env['E2E_BACKEND_PORT'] ?? '48080'}`;
const email = `e2e-${Date.now()}@example.com`;
const initialPassword = 'initial-password-12';
const resetPassword = 'reset-password-12';

test('completes pasted-token authentication and bounded logout', async ({ page }) => {
  test.skip(!emailLog, 'run through e2e/run.sh so the isolated email log is configured');
  await page.goto('/app/register');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(initialPassword);
  await page.getByLabel('Confirmar contraseña').fill(initialPassword);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL(/\/app\/check-email$/);

  await page.goto('/app/verify');
  await page.getByLabel('Código de verificación').fill(await waitForToken('Verification email queued'));
  await page.getByRole('button', { name: 'Verificar cuenta' }).click();
  await expect(page).toHaveURL(/\/app\/login$/);

  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(initialPassword);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('status')).toContainText('Sesión activa');
  const authCookies = await page.context().cookies();
  expect(authCookies.filter(({ name }) => ['SL_ACCESS', 'SL_REFRESH', 'XSRF-TOKEN'].includes(name))).toHaveLength(3);
  expect(authCookies.find(({ name }) => name === 'SL_ACCESS')?.secure).toBe(false);

  await page.goto('/app/recover');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByRole('button', { name: 'Enviar correo de recuperación' }).click();
  await expect(page).toHaveURL(/\/app\/check-email$/);

  await page.goto('/app/reset');
  await page.getByLabel('Código de recuperación').fill(await waitForToken('Password reset email queued'));
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(resetPassword);
  await page.getByLabel('Confirmar nueva contraseña').fill(resetPassword);
  await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
  await expect(page).toHaveURL(/\/app\/login$/);

  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(resetPassword);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByRole('link', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/app\/logout$/);
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('status')).toContainText('La sesión está cerrada');
  await expect(page.getByRole('link', { name: 'Iniciar sesión', exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify({ href: location.href, local: Object.entries(localStorage), session: Object.entries(sessionStorage) }))).not.toMatch(/token|password|secret/i);
});

test('creates and opens an anonymous public link', async ({ page, request }) => {
  const destination = `https://example.com/e2e-${Date.now()}`;
  await page.goto('/');
  await page.getByLabel('URL de destino').fill(destination);
  await page.getByRole('button', { name: 'Acortar', exact: true }).click();
  const link = page.getByRole('link', { name: /http:\/\/127\.0\.0\.1:\d+\/[A-Za-z0-9]{8}/ });
  const publicUrl = await link.getAttribute('href');
  expect(publicUrl).toBeTruthy();
  expect(publicUrl).not.toContain('token');
  const redirect = await request.get(`${backendUrl}/${publicUrl!.split('/').pop()}`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(302);
  expect(redirect.headers()['location']).toBe(destination);
});

async function waitForToken(prefix: string): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const log = await fs.readFile(emailLog!, 'utf8');
    const line = log.split('\n').find((entry) => entry.includes(prefix));
    const token = line?.match(/token=([^\s]+)/)?.[1];
    if (token) return token;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for isolated email log entry: ${prefix}`);
}
