import fs from 'node:fs';

import { defineConfig } from '@playwright/test';

const frontendPort = process.env['E2E_FRONTEND_PORT'] ?? '44200';
const backendPort = process.env['E2E_BACKEND_PORT'] ?? '48080';
const emailLog = process.env['E2E_EMAIL_LOG_FILE'];

if (!emailLog) throw new Error('E2E_EMAIL_LOG_FILE is required; refusing to run without an isolated email log');
try {
  const stat = fs.lstatSync(emailLog);
  if (!stat.isFile()) throw new Error('not a regular file');
  fs.accessSync(emailLog, fs.constants.R_OK | fs.constants.W_OK);
} catch {
  throw new Error('E2E_EMAIL_LOG_FILE must be an existing readable and writable regular file');
}

const shellQuote = (value: string): string => "'" + value.split("'").join("'\"'\"'") + "'";

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results',
  use: {
    baseURL: `http://127.0.0.1:${frontendPort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: `sh -c '../backend/mvnw -f ../backend/pom.xml spring-boot:run >> ${shellQuote(emailLog)} 2>&1'`,
      url: `http://127.0.0.1:${backendPort}/actuator/health/readiness`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: `npm start -- --host 127.0.0.1 --port ${frontendPort} --proxy-config e2e/proxy.conf.cjs`,
      url: `http://127.0.0.1:${frontendPort}`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
