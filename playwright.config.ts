import { defineConfig } from '@playwright/test';

const browserPath = process.env['MAPS_CHROMIUM'];

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 12_000 },
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:3100',
    browserName: 'chromium',
    launchOptions: {
      executablePath: browserPath,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: 'npm run preview -- 3100',
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: !process.env['CI'],
  },
});
