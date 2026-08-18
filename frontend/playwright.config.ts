import { defineConfig } from '@playwright/test';

const frontendPort = process.env['E2E_FRONTEND_PORT'] ?? '44200';
const backendPort = process.env['E2E_BACKEND_PORT'] ?? '48080';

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
      command: '../backend/mvnw -f ../backend/pom.xml spring-boot:run',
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
