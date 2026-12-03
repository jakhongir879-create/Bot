import { defineConfig, devices } from '@playwright/test'

const API = 'http://localhost:8181'
export default defineConfig({
  testDir: './specs',
  timeout: 90_000,
  workers: 2,
  reporter: [['list']],
  globalSetup: './global-setup.js',
  use: { baseURL: 'http://localhost:4174', trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: 'cd ../server && node --env-file=../e2e/api.env scripts/reset-e2e-db.mjs && node --env-file=../e2e/api.env src/index.js',
      url: `${API}/health`, reuseExistingServer: false, timeout: 60_000, stdout: 'ignore',
    },
    {
      command: 'cd ../web && VITE_DEV_LOGIN=1 VITE_API_URL=http://localhost:8181 npx vite build --outDir dist-e2e --logLevel error && npx vite preview --outDir dist-e2e --port 4174 --strictPort',
      url: 'http://localhost:4174', reuseExistingServer: false, timeout: 120_000,
    },
  ],
})
