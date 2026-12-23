import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 2, // every page renders on the CPU: more at once overloads a laptop and makes the timed tests late
  use: {
    baseURL: 'http://localhost:4174',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  // Not 4173: that is where `npm start` may be running.
  // The real server, with a pretend Open-Meteo and Discord. Tests never reach the network.
  webServer: { command: 'npm run preview', url: 'http://localhost:4174', reuseExistingServer: false, env: { FAKE_UPSTREAM: '1', PORT: '4174' } },
})
