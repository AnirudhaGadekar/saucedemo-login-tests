const { defineConfig } = require('@playwright/test');

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

module.exports = defineConfig({
  testDir: './tests',
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    testIdAttribute: 'data-test',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    ...['chromium', 'firefox'].map(browserName => ({
      name: browserName,
      testMatch: ['**/login.spec.js', '**/inventory.spec.js'],
      use: { browserName, baseURL: 'https://www.saucedemo.com/' },
    })),
    {
      name: 'orders',
      testMatch: '**/orders/*.spec.js',
      use: { browserName: 'chromium', trace: 'off' },
    },
    {
      name: 'public-api',
      testMatch: '**/public/*.spec.js',
      use: { browserName: 'chromium', baseURL: 'https://jsonplaceholder.typicode.com/' },
    },
  ],
});
