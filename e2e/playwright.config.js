const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({ fullyParallel: true, forbidOnly: !!process.env.CI, timeout: 30000, reporter: 'list', use: { trace: 'retain-on-failure' }, projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }, { name: 'webkit', use: { ...devices['Desktop Safari'] } }] });
