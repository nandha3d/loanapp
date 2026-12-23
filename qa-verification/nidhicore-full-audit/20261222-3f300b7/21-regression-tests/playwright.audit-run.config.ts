import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  timeout: 45000,
  retries: 0,
  reporter: [
    ['html', { outputFolder: 'report', open: 'never' }],
    ['json', { outputFile: 'results.json' }],
    ['list'],
  ],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    screenshot: 'on',
    video: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  outputDir: 'test-results',
});
