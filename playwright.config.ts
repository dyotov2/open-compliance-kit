import { defineConfig } from '@playwright/test';

const port = 4399;
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 3,
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: `npm run build && npx astro preview --host 127.0.0.1 --port ${port} --ignore-lock`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
});
