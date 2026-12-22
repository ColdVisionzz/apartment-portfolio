import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  // The real server, with a pretend Open-Meteo and Discord. Tests never reach the network.
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: false, env: { FAKE_UPSTREAM: '1', PORT: '4173' } },
})
