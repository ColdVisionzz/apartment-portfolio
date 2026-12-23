import { defineConfig } from '@playwright/test'

const server = (PORT: string, env = {}) => ({ url: `http://localhost:${PORT}`, reuseExistingServer: false, env: { FAKE_UPSTREAM: '1', PORT, ...env } })
const DIST = 'node_modules/.blog-dist'
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 2, // every page renders on the CPU: more at once overloads a laptop and makes the timed tests late
  use: { baseURL: 'http://localhost:4174' },
  projects: [
    { name: 'chromium', use: { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } },
    // Firefox has lost letters on the computer before.
    { name: 'firefox', testMatch: /(computer|screen)\.spec\.ts/, use: { browserName: 'firefox', launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } } } },
  ],
  // Not 4173: that is where `npm start` may be running.
  // The real server, with a pretend Open-Meteo and Discord. Tests never reach the network.
  webServer: [
    { ...server('4174'), command: 'npm run preview' },
    // The same site with the sample posts in tests/blog, in a folder of its own.
    { ...server('4175', { DIST, BLOG_DIR: 'tests/blog' }), command: `npx vite build --logLevel error --emptyOutDir --outDir ${DIST} && npm run preview` },
  ],
})
